import type { SupabaseClient } from "@supabase/supabase-js";
import { HttpError } from "../http";
import { addDaysIso, clip, isIsoDate, todayIso } from "../prompts";
import type { ChatMissionProposal } from "./chat";

export type ApplyChatChangesInput = {
  db: SupabaseClient;
  userId: string;
  messageId: string;
};

type AppliedChange = { mission_id: string; title: string; action: string; summary: string };
type FailedChange = { mission_id: string; title: string; message: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPEN_STATUSES = ["planned", "in_progress", "rescheduled"];

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function isProposal(value: unknown): value is ChatMissionProposal {
  const p = asRecord(value);
  return (
    typeof p.mission_id === "string" &&
    typeof p.title === "string" &&
    (p.action === "reschedule" || p.action === "reduce" || p.action === "cancel")
  );
}

/**
 * Applies the mission-change suggestions stored on one assistant message after
 * the user confirms them. Every change is checked again against the database
 * before it is written, and each applied change is recorded in mission_events.
 */
export async function runApplyChatChanges(input: ApplyChatChangesInput) {
  const { db, userId } = input;
  const messageId = String(input.messageId ?? "").trim();
  if (!UUID_RE.test(messageId)) {
    throw new HttpError(400, "INVALID_MESSAGE_ID", "That message could not be found.");
  }

  const { data: messageData, error: messageError } = await db
    .from("messages")
    .select("id, conversation_id, role, metadata")
    .eq("id", messageId)
    .eq("user_id", userId)
    .maybeSingle();
  if (messageError) throw new HttpError(500, "DATABASE_ERROR", "We could not open that message. Please try again.");
  if (!messageData) {
    throw new HttpError(404, "MESSAGE_NOT_FOUND", "That message no longer exists.");
  }
  const message = messageData as { id: string; conversation_id: string; role: string; metadata: unknown };
  const metadata = asRecord(message.metadata);
  const rawProposals = Array.isArray(metadata.proposals) ? metadata.proposals : [];
  const proposals = rawProposals.filter(isProposal).slice(0, 3);

  if (proposals.length === 0) {
    throw new HttpError(400, "NO_CHANGES", "There are no mission changes to apply for this message.");
  }
  if (metadata.proposals_applied_at) {
    throw new HttpError(409, "ALREADY_APPLIED", "These mission changes were already applied.");
  }

  const today = todayIso();
  const latestDate = addDaysIso(today, 30);
  const applied: AppliedChange[] = [];
  const failed: FailedChange[] = [];

  for (const proposal of proposals) {
    const { data: missionData, error: missionError } = await db
      .from("missions")
      .select("id, title, status, mission_date, estimated_minutes, difficulty")
      .eq("id", proposal.mission_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (missionError) {
      failed.push({ mission_id: proposal.mission_id, title: proposal.title, message: "Could not load this mission." });
      continue;
    }
    if (!missionData) {
      failed.push({ mission_id: proposal.mission_id, title: proposal.title, message: "This mission no longer exists." });
      continue;
    }
    const mission = missionData as {
      id: string;
      title: string;
      status: string;
      mission_date: string;
      estimated_minutes: number | null;
      difficulty: number | null;
    };
    if (!OPEN_STATUSES.includes(mission.status)) {
      failed.push({
        mission_id: mission.id,
        title: mission.title,
        message: `This mission is already ${mission.status}.`,
      });
      continue;
    }

    const reason = clip(proposal.reason, 200) || "Confirmed in Zaza chat";

    if (proposal.action === "reschedule") {
      const newDate = proposal.suggested_date;
      if (!isIsoDate(newDate) || newDate < today || newDate > latestDate) {
        failed.push({ mission_id: mission.id, title: mission.title, message: "The suggested date is not valid." });
        continue;
      }
      const { error } = await db.rpc("reschedule_mission", {
        p_mission_id: mission.id,
        p_new_date: newDate,
        p_reason: `Zaza chat: ${reason}`,
      });
      if (error) {
        failed.push({ mission_id: mission.id, title: mission.title, message: "Could not move this mission." });
        continue;
      }
      applied.push({
        mission_id: mission.id,
        title: mission.title,
        action: "reschedule",
        summary: `Moved to ${newDate}`,
      });
      continue;
    }

    if (proposal.action === "reduce") {
      const n = proposal.suggested_minutes;
      if (typeof n !== "number" || !Number.isFinite(n)) {
        failed.push({ mission_id: mission.id, title: mission.title, message: "The suggested length is missing." });
        continue;
      }
      let minutes = Math.min(120, Math.max(5, Math.round(n)));
      if (mission.estimated_minutes != null && minutes >= mission.estimated_minutes) {
        minutes = mission.estimated_minutes - 5;
      }
      if (minutes < 5) {
        failed.push({ mission_id: mission.id, title: mission.title, message: "This mission is already very short." });
        continue;
      }
      const { data: updated, error } = await db
        .from("missions")
        .update({ estimated_minutes: minutes })
        .eq("id", mission.id)
        .eq("user_id", userId)
        .in("status", OPEN_STATUSES)
        .select("id");
      if (error || !Array.isArray(updated) || updated.length === 0) {
        failed.push({ mission_id: mission.id, title: mission.title, message: "Could not shorten this mission." });
        continue;
      }
      const { error: eventError } = await db.from("mission_events").insert({
        user_id: userId,
        mission_id: mission.id,
        event_type: "rescheduled",
        from_date: mission.mission_date,
        to_date: mission.mission_date,
        reason: `Shortened to ${minutes} min via Zaza chat: ${reason}`,
      });
      if (eventError) console.warn("[api] mission_events insert failed after reduce:", eventError.message);
      applied.push({
        mission_id: mission.id,
        title: mission.title,
        action: "reduce",
        summary: `Shortened to ${minutes} min`,
      });
      continue;
    }

    // cancel
    const { data: updated, error } = await db
      .from("missions")
      .update({ status: "cancelled" })
      .eq("id", mission.id)
      .eq("user_id", userId)
      .in("status", OPEN_STATUSES)
      .select("id");
    if (error || !Array.isArray(updated) || updated.length === 0) {
      failed.push({ mission_id: mission.id, title: mission.title, message: "Could not cancel this mission." });
      continue;
    }
    const { error: eventError } = await db.from("mission_events").insert({
      user_id: userId,
      mission_id: mission.id,
      event_type: "cancelled",
      reason: `Cancelled via Zaza chat: ${reason}`,
    });
    if (eventError) console.warn("[api] mission_events insert failed after cancel:", eventError.message);
    applied.push({ mission_id: mission.id, title: mission.title, action: "cancel", summary: "Cancelled" });
  }

  /* ---------- Record the outcome on the message and add a status note ---------- */
  const now = new Date().toISOString();
  const { error: metaError } = await db
    .from("messages")
    .update({
      metadata: {
        ...metadata,
        proposals_applied_at: now,
        proposals_result: { applied: applied.length, failed: failed.length },
      },
    })
    .eq("id", message.id)
    .eq("user_id", userId);
  if (metaError) console.warn("[api] could not mark proposals as applied:", metaError.message);

  const appliedText = applied.map((a) => `“${clip(a.title, 80)}” ${a.summary.toLowerCase()}`).join("; ");
  const failedText = failed.map((f) => `“${clip(f.title, 80)}” (${f.message.toLowerCase()})`).join("; ");
  let content: string;
  if (applied.length > 0 && failed.length === 0) {
    content = `Mission changes applied: ${appliedText}.`;
  } else if (applied.length > 0) {
    content = `Mission changes applied: ${appliedText}. Could not apply: ${failedText}.`;
  } else {
    content = `No mission changes were applied. ${failedText}.`;
  }

  const { data: systemRow, error: systemError } = await db
    .from("messages")
    .insert({
      user_id: userId,
      conversation_id: message.conversation_id,
      role: "system",
      content,
      metadata: { kind: "mission_changes", applied: applied.length, failed: failed.length },
    })
    .select("id, created_at")
    .single();
  if (systemError) throw new HttpError(500, "DATABASE_ERROR", "The changes were saved, but the chat note could not be saved.");
  const savedSystem = systemRow as { id: string; created_at: string };

  return {
    messageId: message.id,
    applied,
    failed,
    systemMessage: { id: savedSystem.id, content, createdAt: savedSystem.created_at },
  };
}
