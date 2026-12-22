import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import {
  ArrowUp,
  CalendarClock,
  Check,
  Clock,
  MessageSquare,
  Plus,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "../components/Button";
import { Card, CardHead } from "../components/Card";
import { DoodleNote, PageDoodles } from "../components/Doodles";
import { PageHeader } from "../components/PageHeader";
import { Spinner } from "../components/Spinner";
import { COMPANION_NAME } from "../data/navigation";
import { useAuth } from "../lib/auth";
import {
  AiApiError,
  applyChatMissionChanges,
  PERSONALITY_LABELS,
  personalityFromAnswers,
  sendChatMessage,
  type ChatMissionProposal,
  type Personality,
} from "../lib/ai";
import { listConversations, listMessages } from "../lib/db";
import type { ConversationRow, MessageRow } from "../lib/database.types";
import { addDaysToIso, formatShortIsoDate, toLocalIsoDate, todayLocalIso } from "../lib/utils";

type ChatMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  proposals?: ChatMissionProposal[];
  appliedAt?: string | null;
};

const PROMPTS = [
  "What should I focus on today?",
  "I feel stuck on one of my goals",
  "I need to change today's plan",
  "Reflect on my week so far",
];

const TRAITS = ["Knows your goals", "Remembers the context", "Speaks in your style"];

function errorMessage(err: unknown): string {
  if (err instanceof AiApiError) {
    return err.retryAfterSeconds ? `${err.message} (about ${err.retryAfterSeconds}s)` : err.message;
  }
  return err instanceof Error ? err.message : "Something went wrong. Please try again.";
}

function toChatMessage(row: MessageRow): ChatMessage {
  if (row.role === "system") {
    return { id: row.id, role: "system", content: row.content };
  }
  const meta = (row.metadata ?? {}) as Record<string, unknown>;
  const rawProposals = row.role === "assistant" && Array.isArray(meta.proposals) ? meta.proposals : [];
  const proposals = rawProposals
    .filter((p): p is ChatMissionProposal => {
      if (!p || typeof p !== "object") return false;
      const item = p as Record<string, unknown>;
      return typeof item.mission_id === "string" && typeof item.title === "string";
    })
    .slice(0, 3);
  return {
    id: row.id,
    role: row.role === "assistant" ? "assistant" : "user",
    content: row.content,
    proposals: proposals.length > 0 ? proposals : undefined,
    appliedAt: typeof meta.proposals_applied_at === "string" ? meta.proposals_applied_at : null,
  };
}

function conversationTime(conversation: ConversationRow): string {
  const stamp = conversation.last_message_at ?? conversation.created_at;
  const date = new Date(stamp);
  if (Number.isNaN(date.getTime())) return "";
  const iso = toLocalIsoDate(date);
  const today = todayLocalIso();
  if (iso === today) return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (iso === addDaysToIso(today, -1)) return "Yesterday";
  return formatShortIsoDate(iso);
}

function proposalLabel(proposal: ChatMissionProposal): string {
  if (proposal.action === "reschedule" && proposal.suggested_date) {
    return `Move to ${formatShortIsoDate(proposal.suggested_date)}`;
  }
  if (proposal.action === "reduce" && proposal.suggested_minutes) {
    return `Shorten to ${proposal.suggested_minutes} min`;
  }
  if (proposal.action === "cancel") return "Cancel mission";
  return proposal.action;
}

function ProposalIcon({ action }: { action: ChatMissionProposal["action"] }) {
  if (action === "reschedule") return <CalendarClock size={13} aria-hidden="true" />;
  if (action === "reduce") return <Clock size={13} aria-hidden="true" />;
  return <X size={13} aria-hidden="true" />;
}

export function CompanionPage() {
  const { profile } = useAuth();
  const [searchParams] = useSearchParams();
  const query = searchParams.get("q") ?? "";
  const isLegacyCheckIn = searchParams.get("checkin") === "1";

  const basePersonality = useMemo(() => personalityFromAnswers(profile?.answers), [profile?.answers]);

  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [input, setInput] = useState(query);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryText, setRetryText] = useState<string | null>(null);
  const [styles, setStyles] = useState<Personality[] | null>(null);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<{ messageId: string; text: string } | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const switchToken = useRef(0);

  useEffect(() => {
    if (query) setInput(query);
  }, [query]);

  // Load the user's conversations and open the most recent one.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await listConversations();
        if (!active) return;
        setConversations(list);
        const latest = list[0];
        if (latest) {
          const rows = await listMessages(latest.id);
          if (!active) return;
          setActiveId(latest.id);
          setMessages(rows.map(toChatMessage));
        }
      } catch (err) {
        if (active) setError(errorMessage(err));
      } finally {
        if (active) {
          setHistoryLoading(false);
          setConversationsLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, sending]);

  const activeConversation = conversations.find((c) => c.id === activeId) ?? null;
  const activeStyles = styles && styles.length > 0 ? styles : [basePersonality];
  const blendLabel = activeStyles.map((s) => PERSONALITY_LABELS[s]).join(" + ");

  const openConversation = async (id: string) => {
    if (sending || historyLoading || id === activeId) return;
    const token = ++switchToken.current;
    setHistoryLoading(true);
    setError(null);
    setRetryText(null);
    setApplyError(null);
    try {
      const rows = await listMessages(id);
      if (token !== switchToken.current) return;
      setActiveId(id);
      setMessages(rows.map(toChatMessage));
    } catch (err) {
      if (token !== switchToken.current) return;
      setError(errorMessage(err));
    } finally {
      if (token === switchToken.current) setHistoryLoading(false);
    }
  };

  const startNewChat = () => {
    if (sending) return;
    switchToken.current += 1;
    setActiveId(null);
    setMessages([]);
    setError(null);
    setRetryText(null);
    setApplyError(null);
    setDismissed(new Set());
    setInput("");
    setHistoryLoading(false);
    inputRef.current?.focus();
  };

  const send = async (raw: string) => {
    const text = raw.trim();
    if (!text || sending || historyLoading) return;
    setError(null);
    setRetryText(null);
    setApplyError(null);

    const tempId = `pending-${Date.now()}`;
    setMessages((prev) => [...prev, { id: tempId, role: "user", content: text }]);
    setInput("");
    setSending(true);

    try {
      const result = await sendChatMessage({ conversationId: activeId, message: text });
      setActiveId(result.conversationId);
      setStyles(result.personalityStyles);
      setMessages((prev) => [
        ...prev.map((m) =>
          m.id === tempId ? { id: result.userMessage.id, role: "user" as const, content: result.userMessage.content } : m,
        ),
        {
          id: result.assistantMessage.id,
          role: "assistant" as const,
          content: result.assistantMessage.content,
          proposals: result.assistantMessage.proposals.length > 0 ? result.assistantMessage.proposals : undefined,
          appliedAt: null,
        },
      ]);
      // Keep the conversation list true to the database (new titles, order, timestamps).
      try {
        setConversations(await listConversations());
      } catch {
        // The reply is already on screen; the list will refresh on the next visit.
      }
    } catch (err) {
      // Remove the optimistic message so history stays honest, and give the text back.
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setInput((current) => current || text);
      setError(errorMessage(err));
      setRetryText(text);
    } finally {
      setSending(false);
    }
  };

  const applyProposals = async (messageId: string) => {
    if (applyingId || sending) return;
    setApplyingId(messageId);
    setApplyError(null);
    try {
      const result = await applyChatMissionChanges({ messageId });
      setMessages((prev) => [
        ...prev.map((m) => (m.id === messageId ? { ...m, appliedAt: new Date().toISOString() } : m)),
        { id: result.systemMessage.id, role: "system" as const, content: result.systemMessage.content },
      ]);
      try {
        setConversations(await listConversations());
      } catch {
        // Non-critical refresh.
      }
    } catch (err) {
      setApplyError({ messageId, text: errorMessage(err) });
    } finally {
      setApplyingId(null);
    }
  };

  const dismissProposals = (messageId: string) => {
    setDismissed((prev) => new Set(prev).add(messageId));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(input);
  };

  if (isLegacyCheckIn) return <Navigate to="/checkin" replace />;

  return (
    <div className="page">
      <PageDoodles variant="companion" />
      <PageHeader
        eyebrow="AI Companion"
        title={
          <>
            A quiet voice in your <em>corner.</em>
          </>
        }
        description="Bring a goal, a wobble, or a half-formed idea. Zaza listens closely and helps you turn good intentions into steady action."
      />

      <div className="page-flourish">
        <DoodleNote icon="sparkle">talk it out, then take one small step</DoodleNote>
      </div>

      <div className="companion-grid">
        <div className="companion-side">
          {/* Companion profile */}
          <Card tone="olive" className="sage-panel">
            <span className="orb orb--b" aria-hidden="true" />
            <span className="glyph glyph--lg" aria-hidden="true">
              <Sparkles size={30} strokeWidth={1.4} />
            </span>
            <p className="card__eyebrow">Your companion</p>
            <h2 className="sage-panel__name">{COMPANION_NAME}</h2>
            <p className="sage-panel__role">Part strategist, part gentle nudge</p>
            <p className="sage-panel__text">
              Zaza knows your saved profile, your goals and the promises you are keeping. It adapts to
              your energy — direct when you need a push, warm when you need a pause.
            </p>
            <div className="traits">
              {TRAITS.map((t) => (
                <span key={t} className="trait">
                  {t}
                </span>
              ))}
            </div>
            <p className="sage-panel__note">
              Powered by DeepSeek · {blendLabel} {activeStyles.length > 1 ? "blend" : "style"}
            </p>
          </Card>

          {/* Conversation history */}
          <Card className="conv-card">
            <CardHead
              eyebrow="History"
              icon={<MessageSquare size={13} aria-hidden="true" />}
              title="Your chats"
              action={
                <Button variant="dark" size="sm" onClick={startNewChat} disabled={sending || historyLoading}>
                  <Plus size={14} aria-hidden="true" />
                  New chat
                </Button>
              }
            />
            {conversationsLoading ? (
              <div className="chat__loading" role="status">
                <Spinner size={16} />
                <span>Loading your chats…</span>
              </div>
            ) : conversations.length === 0 ? (
              <p className="card__note">
                No conversations yet. Ask {COMPANION_NAME} anything to start your first one. Every chat is
                saved here.
              </p>
            ) : (
              <div className="conv-list">
                {conversations.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`conv-item ${c.id === activeId ? "is-active" : ""}`.trim()}
                    aria-pressed={c.id === activeId}
                    disabled={sending || historyLoading}
                    onClick={() => void openConversation(c.id)}
                  >
                    <span className="conv-item__title">{c.title}</span>
                    <span className="conv-item__meta">
                      {conversationTime(c)}
                      {c.is_archived ? " · archived" : ""}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Chat */}
        <Card className="chat">
          <header className="chat__head">
            <span className="glyph glyph--sm" aria-hidden="true">
              <Sparkles size={16} strokeWidth={1.6} />
            </span>
            <div className="chat__head-text">
              <p className="chat__name">{COMPANION_NAME}</p>
              <p className="chat__status">
                <span className="chat__dot" aria-hidden="true" />
                <span className="chat__status-text">
                  {sending
                    ? "Thinking…"
                    : `${blendLabel} style · ${activeConversation ? activeConversation.title : "New conversation"}`}
                </span>
              </p>
            </div>
          </header>

          <div className="chat__body" aria-live="polite">
            {historyLoading ? (
              <div className="chat__loading" role="status">
                <Spinner size={20} />
                <span>Loading your conversation…</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="chat__empty">
                <span className="glyph glyph--sm" aria-hidden="true">
                  <Sparkles size={16} strokeWidth={1.6} />
                </span>
                <p className="chat__empty-title">Start a conversation with {COMPANION_NAME}.</p>
                <p className="chat__empty-text">
                  Ask about your goals, a setback, procrastination, or what to do next. {COMPANION_NAME} uses
                  your saved profile, missions and check-ins, and remembers this conversation.
                </p>
              </div>
            ) : (
              messages.map((m) => {
                if (m.role === "system") {
                  return (
                    <div key={m.id} className="bubble bubble--system" role="status">
                      <span className="bubble__system-text">{m.content}</span>
                    </div>
                  );
                }
                if (m.role === "user") {
                  return (
                    <div key={m.id} className="bubble bubble--user">
                      <p className="bubble__text">{m.content}</p>
                    </div>
                  );
                }
                const showProposals = m.proposals && m.proposals.length > 0 && !dismissed.has(m.id);
                return (
                  <div
                    key={m.id}
                    className={`bubble bubble--sage ${showProposals ? "bubble--wide" : ""}`.trim()}
                  >
                    <span className="bubble__mark" aria-hidden="true">
                      <Sparkles size={13} strokeWidth={1.6} />
                    </span>
                    <div className="bubble__stack">
                      <p className="bubble__text">{m.content}</p>
                      {showProposals && m.proposals && (
                        <div className="proposals" role="group" aria-label="Suggested mission changes">
                          <p className="proposals__title">Suggested plan changes</p>
                          <ul className="proposals__list">
                            {m.proposals.map((p, i) => (
                              <li key={`${p.mission_id}-${i}`} className="proposal">
                                <div className="proposal__top">
                                  <span className="adjust-action">
                                    <ProposalIcon action={p.action} />
                                    {proposalLabel(p)}
                                  </span>
                                  <span className="proposal__mission">{p.title}</span>
                                </div>
                                <p className="proposal__reason">{p.reason}</p>
                              </li>
                            ))}
                          </ul>
                          {m.appliedAt ? (
                            <p className="proposals__done">
                              <Check size={14} aria-hidden="true" />
                              Changes applied.
                            </p>
                          ) : (
                            <div className="proposals__actions">
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => void applyProposals(m.id)}
                                disabled={applyingId !== null || sending}
                              >
                                {applyingId === m.id ? (
                                  <Spinner size={14} light />
                                ) : (
                                  <Check size={14} aria-hidden="true" />
                                )}
                                {applyingId === m.id ? "Applying…" : "Apply changes"}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => dismissProposals(m.id)}
                                disabled={applyingId !== null}
                              >
                                Not now
                              </Button>
                            </div>
                          )}
                          {applyError?.messageId === m.id && (
                            <p className="proposal__error" role="alert">
                              {applyError.text}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {sending && (
              <div className="bubble bubble--sage bubble--pending" role="status" aria-label={`${COMPANION_NAME} is thinking`}>
                <span className="bubble__mark" aria-hidden="true">
                  <Sparkles size={13} strokeWidth={1.6} />
                </span>
                <span className="bubble__typing" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {error && (
            <div className="chat__error form-alert form-alert--error" role="alert">
              <span>{error}</span>
              {retryText && !sending && (
                <button type="button" className="chat__retry" onClick={() => void send(retryText)}>
                  <RotateCcw size={13} aria-hidden="true" />
                  Try again
                </button>
              )}
            </div>
          )}

          <div className="chat__prompts">
            {PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                className="chip chip--light"
                disabled={sending || historyLoading}
                onClick={() => void send(p)}
              >
                {p}
              </button>
            ))}
          </div>

          <form className="composer" onSubmit={onSubmit}>
            <label className="sr-only" htmlFor="chat-input">
              Message {COMPANION_NAME}
            </label>
            <input
              ref={inputRef}
              id="chat-input"
              className="composer__input"
              placeholder={`Message ${COMPANION_NAME}…`}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              autoComplete="off"
              maxLength={2000}
              disabled={historyLoading}
            />
            <button
              type="submit"
              className="composer__btn"
              aria-label="Send message"
              disabled={sending || historyLoading || !input.trim()}
            >
              {sending ? <Spinner size={16} light /> : <ArrowUp size={18} aria-hidden="true" />}
            </button>
          </form>
        </Card>
      </div>
    </div>
  );
}
