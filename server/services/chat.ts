import type { SupabaseClient } from "@supabase/supabase-js";
import { loadUserContext } from "../context";
import { createChatCompletion, type ChatMessage } from "../deepseek";
import { HttpError, parseJsonFromModel } from "../http";
import { PERSONALITIES, normalizePersonality, type Personality } from "../personalities";
import { addDaysIso, buildSystemPrompt, clip, isIsoDate, todayIso } from "../prompts";
import { computeStyleBlend } from "../styles";

export type ChatInput = {
  db: SupabaseClient;
  userId: string;
  conversationId?: string | null;
  message: string;
  personalityOverride?: string | null;
};

export type ChatProposalAction = "reschedule" | "reduce" | "cancel";

export type ChatMissionProposal = {
  mission_id: string;
  title: string;
  action: ChatProposalAction;
  suggested_date: string | null;
  suggested_minutes: number | null;
  reason: string;
};

export type ChatOutput = {
  conversationId: string;
  conversationTitle: string;
  personality: Personality;
  personalityStyles: Personality[];
  model: string;
  userMessage: { id: string; content: string; createdAt: string };
  assistantMessage: {
    id: string;
    content: string;
    createdAt: string;
    proposals: ChatMissionProposal[];
  };
};

type OpenMission = {
  id: string;
  mission_date: string;
  title: string;
  estimated_minutes: number | null;
  difficulty: number | null;
  status: string;
};

const MAX_MESSAGE_LENGTH = 2000;
const HISTORY_LIMIT = 12;
const HISTORY_CHAR_BUDGET = 7000;
const HISTORY_MESSAGE_CLIP = 1500;
const CHAT_CONTEXT_CLIP = 6000;
const PROPOSAL_ACTIONS: ChatProposalAction[] = ["reschedule", "reduce", "cancel"];

/** Turns raw model output into safe proposals that point at real, still-open missions. */
export function sanitizeProposals(
  raw: unknown,
  openMissions: OpenMission[],
  today: string,
): ChatMissionProposal[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map(openMissions.map((m) => [m.id, m]));
  const byTitle = new Map(openMissions.map((m) => [m.title.trim().toLowerCase(), m]));
  const latestDate = addDaysIso(today, 30);
  const out: ChatMissionProposal[] = [];

  for (const item of raw) {
    if (out.length >= 3) break;
    if (!item || typeof item !== "object") continue;
    const a = item as Record<string, unknown>;
    const rawAction = String(a.action ?? "").trim().toLowerCase();
    if (!(PROPOSAL_ACTIONS as string[]).includes(rawAction)) continue;
    const action = rawAction as ChatProposalAction;

    const rawId = typeof a.mission_id === "string" ? a.mission_id.trim() : "";
    const rawTitle = typeof a.title === "string" ? a.title.trim().toLowerCase() : "";
    const target = (rawId && byId.get(rawId)) || (rawTitle && byTitle.get(rawTitle)) || null;
    if (!target) continue;
    if (out.some((p) => p.mission_id === target.id)) continue;

    const reason = clip(a.reason, 220);
    if (!reason) continue;

    let suggestedDate: string | null = null;
    if (action === "reschedule") {
      if (!isIsoDate(a.suggested_date) || a.suggested_date < today || a.suggested_date > latestDate) continue;
      if (a.suggested_date === target.mission_date) continue;
      suggestedDate = a.suggested_date;
    }

    let suggestedMinutes: number | null = null;
    if (action === "reduce") {
      const n = typeof a.suggested_minutes === "number" ? a.suggested_minutes : Number(a.suggested_minutes);
      if (!Number.isFinite(n)) continue;
      let minutes = Math.min(120, Math.max(5, Math.round(n)));
      if (target.estimated_minutes != null && minutes >= target.estimated_minutes) {
        minutes = target.estimated_minutes - 5;
        if (minutes < 5) continue;
      }
      suggestedMinutes = minutes;
    }

    out.push({
      mission_id: target.id,
      title: target.title,
      action,
      suggested_date: suggestedDate,
      suggested_minutes: suggestedMinutes,
      reason,
    });
  }
  return out;
}

/** Loads the user's still-open missions (today, upcoming and recent pending). */
export async function loadOpenMissions(
  db: SupabaseClient,
  userId: string,
  today: string,
): Promise<OpenMission[]> {
  const { data, error } = await db
    .from("missions")
    .select("id, mission_date, title, estimated_minutes, difficulty, status")
    .eq("user_id", userId)
    .in("status", ["planned", "in_progress", "rescheduled"])
    .gte("mission_date", addDaysIso(today, -30))
    .lte("mission_date", addDaysIso(today, 30))
    .order("mission_date", { ascending: true })
    .order("sort_order", { ascending: true })
    .limit(25);
  if (error) throw new HttpError(500, "DATABASE_ERROR", "We could not load your missions. Please try again.");
  return (data ?? []) as OpenMission[];
}

function buildHistory(rows: { role: string; content: string }[]): ChatMessage[] {
  const clipped = rows.map((row) => ({
    role: (row.role === "assistant" ? "assistant" : "user") as "assistant" | "user",
    content: clip(row.content, HISTORY_MESSAGE_CLIP),
  }));
  const kept: ChatMessage[] = [];
  let used = 0;
  for (let i = clipped.length - 1; i >= 0; i -= 1) {
    const msg = clipped[i];
    if (kept.length > 0 && used + msg.content.length > HISTORY_CHAR_BUDGET) break;
    kept.unshift(msg);
    used += msg.content.length;
  }
  return kept;
}

/**
 * One chat turn: saves the user message, calls DeepSeek with an optimised
 * slice of context and history, validates any mission-change proposals, and
 * saves the reply. Proposals are only suggestions until the user confirms.
 */
export async function runChat(input: ChatInput): Promise<ChatOutput> {
  const { db, userId } = input;
  const text = input.message.trim();
  if (!text) throw new HttpError(400, "EMPTY_MESSAGE", "Write a message first.");
  if (text.length > MAX_MESSAGE_LENGTH) {
    throw new HttpError(400, "MESSAGE_TOO_LONG", `Keep your message under ${MAX_MESSAGE_LENGTH} characters.`);
  }

  const requested = String(input.personalityOverride ?? "").trim().toUpperCase();
  const override = (PERSONALITIES as string[]).includes(requested) ? normalizePersonality(requested) : null;
  const today = todayIso();

  // 1. Use the given conversation, or create a new one owned by this user.
  let conversation: { id: string; title: string } | null = null;
  if (input.conversationId) {
    const { data, error } = await db
      .from("conversations")
      .select("id, title")
      .eq("id", input.conversationId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new HttpError(500, "DATABASE_ERROR", "We could not open that conversation. Please try again.");
    if (!data) throw new HttpError(404, "CONVERSATION_NOT_FOUND", "That conversation no longer exists.");
    conversation = data as { id: string; title: string };
  }

  // 2. Saved profile, goals, missions, check-ins and open missions in parallel.
  const [context, openMissions] = await Promise.all([
    loadUserContext(db, userId),
    loadOpenMissions(db, userId, today),
  ]);

  const basePersonality: Personality = override ?? context.personality;
  const blend = computeStyleBlend(basePersonality, context.stylePreferences);

  let createdConversation = false;
  if (!conversation) {
    const title = text.length > 48 ? `${text.slice(0, 48).trimEnd()}…` : text;
    const { data, error } = await db
      .from("conversations")
      .insert({ user_id: userId, title, context: "general" })
      .select("id, title")
      .single();
    if (error) throw new HttpError(500, "DATABASE_ERROR", "We could not start a new conversation. Please try again.");
    conversation = data as { id: string; title: string };
    createdConversation = true;
  }

  // 3. Latest messages in this conversation, trimmed to fit a small token budget.
  const { data: historyRows, error: historyError } = await db
    .from("messages")
    .select("role, content")
    .eq("conversation_id", conversation.id)
    .eq("user_id", userId)
    .in("role", ["user", "assistant"])
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  if (historyError) throw new HttpError(500, "DATABASE_ERROR", "We could not load your conversation history. Please try again.");

  const history = buildHistory(((historyRows ?? []) as { role: string; content: string }[]).slice().reverse());

  // 4. Save the user message first.
  const { data: userRow, error: userError } = await db
    .from("messages")
    .insert({ user_id: userId, conversation_id: conversation.id, role: "user", content: text })
    .select("id, created_at")
    .single();
  if (userError) throw new HttpError(500, "DATABASE_ERROR", "We could not save your message. Please try again.");
  const savedUser = userRow as { id: string; created_at: string };
  const convId = conversation.id;
  const convTitle = conversation.title;

  // 5. Call DeepSeek. On any failure, remove the saved user message (and an empty new conversation).
  try {
    const openMissionsText =
      openMissions.length === 0
        ? "- No open missions right now."
        : openMissions
            .map(
              (m) =>
                `- ${m.id} | ${m.mission_date} | ${clip(m.title, 110)} | ${m.estimated_minutes ?? "?"} min | difficulty ${m.difficulty ?? "?"} | ${m.status}`,
            )
            .join("\n");
    const chatContext = clip(
      `${context.text}\n\nOPEN MISSIONS YOU MAY SUGGEST CHANGES FOR (id | date | title | minutes | difficulty | status):\n${openMissionsText}`,
      CHAT_CONTEXT_CLIP,
    );

    const system = buildSystemPrompt({
      task:
        "Reply to the user's message as their accountability companion. Help them think clearly, and when it fits, point to one concrete next step. When the user asks to move, shorten or cancel a mission, or clearly cannot manage one, include it as a mission_changes suggestion for them to confirm.",
      personality: blend.primary,
      context: chatContext,
      neverJokeAbout: context.neverJokeAbout,
      extraRules: [
        blend.directive,
        "Reply with valid JSON only, no extra text. Shape: " +
          '{"reply":"your message to the user, plain text, no markdown headings or code blocks, under 170 words unless the user asks for more",' +
          '"mission_changes":[{"mission_id":"id from OPEN MISSIONS or null","action":"reschedule|reduce|cancel","suggested_date":"YYYY-MM-DD or null","suggested_minutes":number or null,"reason":"short why"}]}. ' +
          "Rules for mission_changes: usually return an empty array. Add 1 to 3 changes only when the user asks to change, move, shorten or cancel a mission, or when their situation clearly calls for it. Never include completed, skipped or cancelled missions. Only use ids from OPEN MISSIONS. suggested_date must be today or later and at most 30 days away. reduce needs suggested_minutes from 5 to 120 and shorter than the current length. cancel removes an open mission. Never say a change is already done: say you suggest it and the user can confirm it with the buttons under your message. " +
          "Reply rules: be specific to this user's real goals, missions, check-ins and words in this conversation. No generic motivational quotes. Never invent missions, numbers or events.",
      ].join("\n"),
    });

    const result = await createChatCompletion({
      messages: [{ role: "system", content: system }, ...history, { role: "user", content: text }],
      json: true,
      temperature: 0.8,
      maxTokens: 800,
    });

    const parsed = parseJsonFromModel(result.content) as Record<string, unknown>;
    const reply = clip(parsed.reply, 4000);
    if (!reply) {
      throw new HttpError(502, "AI_INVALID_RESPONSE", "The AI service returned an empty reply. Please try again.");
    }
    const proposals = sanitizeProposals(parsed.mission_changes, openMissions, today);

    const { data: assistantRow, error: assistantError } = await db
      .from("messages")
      .insert({
        user_id: userId,
        conversation_id: convId,
        role: "assistant",
        content: reply,
        model: result.model,
        token_count: result.usage?.completionTokens ?? null,
        metadata: {
          proposals,
          personality: blend.primary,
          personality_styles: blend.styles,
        },
      })
      .select("id, created_at")
      .single();
    if (assistantError) throw new HttpError(500, "DATABASE_ERROR", "The reply arrived but could not be saved. Please try again.");
    const savedAssistant = assistantRow as { id: string; created_at: string };

    return {
      conversationId: convId,
      conversationTitle: convTitle,
      personality: blend.primary,
      personalityStyles: blend.styles,
      model: result.model,
      userMessage: { id: savedUser.id, content: text, createdAt: savedUser.created_at },
      assistantMessage: {
        id: savedAssistant.id,
        content: reply,
        createdAt: savedAssistant.created_at,
        proposals,
      },
    };
  } catch (error) {
    await db.from("messages").delete().eq("id", savedUser.id).eq("user_id", userId);
    if (createdConversation) {
      await db.from("conversations").delete().eq("id", convId).eq("user_id", userId);
    }
    throw error;
  }
}
