import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ClipboardCheck, Sparkles, Target } from "lucide-react";
import { Button } from "../components/Button";
import { Card, CardHead } from "../components/Card";
import { EmptyState } from "../components/EmptyState";
import { DoodleNote, PageDoodles } from "../components/Doodles";
import { FeedbackView, MISS_TYPE_LABELS } from "../components/FeedbackView";
import { MoodTrendChart } from "../components/MoodTrendChart";
import { PageHeader } from "../components/PageHeader";
import { PlanErrorBox } from "../components/PlanStates";
import { ScaleInput } from "../components/ScaleInput";
import { Spinner } from "../components/Spinner";
import { COMPANION_NAME } from "../data/navigation";
import { useAuth } from "../lib/auth";
import { AiApiError, analyzeCheckin, PERSONALITY_LABELS, personalityFromAnswers } from "../lib/ai";
import { listCheckins, listMissionsByDate, saveCheckin } from "../lib/db";
import type { CheckinRow } from "../lib/database.types";
import { announceZaza } from "../lib/zaza";
import { addDaysToIso, formatFullDate, formatShortIsoDate, todayLocalIso } from "../lib/utils";

type FormErrors = { win?: string; missed?: string; energy?: string; mood?: string };

function errorText(error: unknown): string {
  if (error instanceof AiApiError || error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

function clipText(value: string, max: number): string {
  const text = value.trim();
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

function formatStamp(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function CheckInPage() {
  const { profile } = useAuth();
  const today = useMemo(() => todayLocalIso(), []);
  const personality = useMemo(() => personalityFromAnswers(profile?.answers), [profile?.answers]);

  const [history, setHistory] = useState<CheckinRow[]>([]);
  const [missions, setMissions] = useState<{ id: string; title: string; status: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [win, setWin] = useState("");
  const [missed, setMissed] = useState("");
  const [missReason, setMissReason] = useState("");
  const [energy, setEnergy] = useState<number | null>(null);
  const [mood, setMood] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [formErrors, setFormErrors] = useState<FormErrors>({});

  const [saving, setSaving] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [aiError, setAiError] = useState<{ checkinId: string; message: string } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const feedbackRef = useRef<HTMLDivElement>(null);

  const refreshHistory = useCallback(async (): Promise<CheckinRow[] | null> => {
    try {
      const rows = await listCheckins(addDaysToIso(today, -29), today);
      setHistory(rows);
      return rows;
    } catch (error) {
      setLoadError(errorText(error));
      return null;
    }
  }, [today]);

  const loadAll = useCallback(async () => {
    try {
      const [rows, todayMissions] = await Promise.all([
        listCheckins(addDaysToIso(today, -29), today),
        listMissionsByDate(today),
      ]);
      setHistory(rows);
      setMissions(todayMissions.map((m) => ({ id: m.id, title: m.title, status: m.status })));
      setLoadError(null);
      return rows;
    } catch (error) {
      setLoadError(errorText(error));
      return null;
    }
  }, [today]);

  useEffect(() => {
    let active = true;
    (async () => {
      const rows = await loadAll();
      if (!active) return;
      if (rows) {
        const todays = rows.find((c) => c.entry_date === today);
        if (todays) {
          setWin(todays.win ?? "");
          setMissed(todays.missed ?? "");
          setMissReason(todays.miss_reason ?? "");
          setEnergy(todays.energy);
          setMood(todays.mood);
          setNote(todays.note ?? "");
          setSelectedId(todays.id);
        } else {
          const latestWithFeedback = rows.find((c) => c.ai_feedback);
          setSelectedId(latestWithFeedback?.id ?? null);
        }
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [loadAll, today]);

  const scrollToFeedback = () => {
    window.setTimeout(() => {
      feedbackRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  };

  const runAnalysis = async (checkinId: string) => {
    setAnalyzingId(checkinId);
    setAiError(null);
    try {
      await analyzeCheckin({ checkinId, personality });
      await refreshHistory();
      setSelectedId(checkinId);
      announceZaza({ type: "checkin" });
    } catch (error) {
      const base = errorText(error);
      const message =
        error instanceof AiApiError && error.retryAfterSeconds
          ? `${base} (about ${error.retryAfterSeconds}s)`
          : base;
      setAiError({ checkinId, message });
      setSelectedId(checkinId);
    } finally {
      setAnalyzingId(null);
    }
  };

  const validate = (): boolean => {
    const errs: FormErrors = {};
    if (!win.trim()) errs.win = "Write at least one thing. If nothing got done, write 'Nothing'.";
    if (!missed.trim()) errs.missed = "Write what you missed, or 'Nothing'.";
    if (energy == null) errs.energy = "Pick a number from 1 to 10.";
    if (mood == null) errs.mood = "Pick a number from 1 to 10.";
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || analyzingId) return;
    setSubmitError(null);
    if (!validate()) return;

    setSaving(true);
    try {
      const saved = await saveCheckin({
        entry_date: today,
        win: win.trim(),
        missed: missed.trim(),
        miss_reason: missReason.trim(),
        energy,
        mood,
        note: note.trim(),
      });
      setSaving(false);
      await refreshHistory();
      setSelectedId(saved.id);
      scrollToFeedback();
      await runAnalysis(saved.id);
      scrollToFeedback();
    } catch (error) {
      setSaving(false);
      setSubmitError(errorText(error));
    }
  };

  const selected = history.find((c) => c.id === selectedId) ?? null;
  const todayCheckin = history.find((c) => c.entry_date === today) ?? null;
  const doneToday = missions.filter((m) => m.status === "completed").length;
  const busy = saving || analyzingId !== null;
  const visibleHistory = history.slice(0, 14);

  return (
    <div className="page">
      <PageDoodles variant="checkin" />
      <PageHeader
        eyebrow="Daily Check-in"
        title={
          <>
            Close the day with <em>honest eyes.</em>
          </>
        }
        description={`Tell ${COMPANION_NAME} what got done and what slipped. Zaza reads your real missions and recent days, then replies in your style with a fair read and a plan for tomorrow.`}
      />

      <div className="page-flourish">
        <DoodleNote icon="heart">honesty is a kind of courage</DoodleNote>
      </div>

      <div className="checkin-grid">
        <div className="checkin-main">
          {/* ---------- Report form ---------- */}
          <Card>
            <CardHead
              eyebrow={formatFullDate(new Date())}
              icon={<ClipboardCheck size={13} aria-hidden="true" />}
              title="How did today go?"
              action={
                todayCheckin ? (
                  <span className="checkin-saved-tag">Saved today</span>
                ) : (
                  <span className="checkin-style-tag">
                    <Sparkles size={12} aria-hidden="true" />
                    {PERSONALITY_LABELS[personality]} style
                  </span>
                )
              }
            />

            {loading ? (
              <div className="chat__loading" role="status">
                <Spinner size={18} />
                <span>Loading today's check-in…</span>
              </div>
            ) : loadError && history.length === 0 ? (
              <PlanErrorBox
                title="We could not load your check-ins."
                message={loadError}
                onRetry={() => {
                  setLoading(true);
                  void loadAll().then(() => setLoading(false));
                }}
              />
            ) : (
              <>
                {todayCheckin && (
                  <p className="checkin-saved-note">
                    Your check-in for today is saved. Change any answer and send it again to get fresh
                    feedback from Zaza.
                  </p>
                )}
                <form className="checkin-form" onSubmit={onSubmit} noValidate>
                  <div className={`field ${formErrors.win ? "field--error" : ""}`.trim()}>
                    <div className="field__top">
                      <label className="field__label" htmlFor="checkin-win">
                        01 · What did you complete today?
                      </label>
                      <span className="field__hint">Big or small. Real things only.</span>
                    </div>
                    <textarea
                      id="checkin-win"
                      className="input input--area"
                      value={win}
                      onChange={(e) => setWin(e.target.value)}
                      placeholder="e.g. Finished the budget draft and took a 20-minute walk."
                      maxLength={1000}
                      rows={3}
                      disabled={busy}
                    />
                    {formErrors.win && (
                      <p className="field__error" role="alert">
                        {formErrors.win}
                      </p>
                    )}
                  </div>

                  <div className={`field ${formErrors.missed ? "field--error" : ""}`.trim()}>
                    <div className="field__top">
                      <label className="field__label" htmlFor="checkin-missed">
                        02 · What did you miss?
                      </label>
                      <span className="field__hint">Write "Nothing" if you kept to your plan.</span>
                    </div>
                    <textarea
                      id="checkin-missed"
                      className="input input--area"
                      value={missed}
                      onChange={(e) => setMissed(e.target.value)}
                      placeholder="e.g. The reading session for my course."
                      maxLength={1000}
                      rows={2}
                      disabled={busy}
                    />
                    {formErrors.missed && (
                      <p className="field__error" role="alert">
                        {formErrors.missed}
                      </p>
                    )}
                  </div>

                  <div className="field">
                    <div className="field__top">
                      <label className="field__label" htmlFor="checkin-miss-reason">
                        03 · Why did you miss it?
                      </label>
                      <span className="field__hint">Optional</span>
                    </div>
                    <textarea
                      id="checkin-miss-reason"
                      className="input input--area"
                      value={missReason}
                      onChange={(e) => setMissReason(e.target.value)}
                      placeholder="e.g. Work ran late and I ran out of energy. Being honest helps Zaza tell a hard day from a habit."
                      maxLength={800}
                      rows={2}
                      disabled={busy}
                    />
                  </div>

                  <ScaleInput
                    id="checkin-energy"
                    label="04 · How was your energy?"
                    value={energy}
                    onChange={setEnergy}
                    lowLabel="Running on empty"
                    highLabel="Full of energy"
                    hint="1 = empty, 10 = full"
                    error={formErrors.energy}
                  />

                  <ScaleInput
                    id="checkin-mood"
                    label="05 · How are you feeling?"
                    value={mood}
                    onChange={setMood}
                    lowLabel="Very low"
                    highLabel="Really good"
                    hint="1 = low, 10 = great"
                    error={formErrors.mood}
                  />

                  <div className="field">
                    <div className="field__top">
                      <label className="field__label" htmlFor="checkin-note">
                        A few words about how you feel
                      </label>
                      <span className="field__hint">Optional</span>
                    </div>
                    <input
                      id="checkin-note"
                      className="input"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="e.g. Tired but relieved. Or: anxious about tomorrow's exam."
                      maxLength={300}
                      disabled={busy}
                    />
                  </div>

                  {submitError && (
                    <div className="form-alert form-alert--error checkin-alert" role="alert">
                      <span>{submitError}</span>
                    </div>
                  )}

                  <Button type="submit" variant="primary" className="checkin-submit" disabled={busy}>
                    {saving ? (
                      <>
                        <Spinner size={16} light />
                        Saving your check-in…
                      </>
                    ) : analyzingId === todayCheckin?.id || (analyzingId && selectedId === analyzingId) ? (
                      <>
                        <Spinner size={16} light />
                        Zaza is reading your day…
                      </>
                    ) : (
                      <>
                        <Sparkles size={16} aria-hidden="true" />
                        {todayCheckin ? "Update check-in and ask Zaza" : "Send check-in to Zaza"}
                      </>
                    )}
                  </Button>
                  <p className="checkin-form__note">
                    Your answers are saved to your account before Zaza replies. Feedback comes from
                    DeepSeek using your real missions and recent check-ins.
                  </p>
                </form>
              </>
            )}
          </Card>

          {/* ---------- Feedback ---------- */}
          <div ref={feedbackRef}>
            <Card>
              <CardHead
                eyebrow="AI feedback"
                icon={<Sparkles size={13} aria-hidden="true" />}
                title={
                  selected
                    ? selected.entry_date === today
                      ? "Zaza's read on today"
                      : `Zaza's read on ${formatShortIsoDate(selected.entry_date)}`
                    : "Zaza's read"
                }
                action={
                  selected && selected.entry_date !== today ? (
                    <button type="button" className="text-link checkin-back" onClick={() => setSelectedId(todayCheckin?.id ?? null)}>
                      Back to today
                    </button>
                  ) : undefined
                }
              />

              {analyzingId ? (
                <div className="plan-loading" role="status" aria-live="polite">
                  <span className="plan-loading__icon" aria-hidden="true">
                    <Spinner size={18} />
                  </span>
                  <div>
                    <p className="plan-loading__title">Zaza is reading your check-in…</p>
                    <p className="plan-loading__text">
                      Comparing your answers with today's missions, your energy and recent days.
                    </p>
                  </div>
                </div>
              ) : aiError && selected?.id === aiError.checkinId ? (
                <>
                  <PlanErrorBox
                    title="Your check-in is saved, but Zaza could not reply."
                    message={aiError.message}
                    onRetry={() => {
                      void runAnalysis(aiError.checkinId);
                    }}
                  />
                  <p className="plan-foot">Your answers are safe. Try again when the service is ready.</p>
                </>
              ) : !selected ? (
                <EmptyState
                  compact
                  icon={Sparkles}
                  title="Zaza's feedback lives here."
                  description="Send today's check-in. Zaza will reply with an honest read of your day, patterns from recent days and a small plan for tomorrow."
                />
              ) : (
                <>
                  <dl className="checkin-recap">
                    <div className="checkin-recap__row">
                      <dt>Completed</dt>
                      <dd>{selected.win || "Not written"}</dd>
                    </div>
                    <div className="checkin-recap__row">
                      <dt>Missed</dt>
                      <dd>{selected.missed || selected.blocker || "Not written"}</dd>
                    </div>
                    {selected.miss_reason && (
                      <div className="checkin-recap__row">
                        <dt>Why</dt>
                        <dd>{selected.miss_reason}</dd>
                      </div>
                    )}
                    <div className="checkin-recap__row">
                      <dt>Energy &amp; mood</dt>
                      <dd>
                        Energy {selected.energy != null ? `${selected.energy}/10` : "—"} · Feeling{" "}
                        {selected.mood != null ? `${selected.mood}/10` : "—"}
                        {selected.note ? ` · ${selected.note}` : ""}
                      </dd>
                    </div>
                  </dl>

                  {selected.ai_feedback ? (
                    <>
                      <FeedbackView feedback={selected.ai_feedback} />
                      <div className="feedback__foot">
                        <span className="plan-foot">
                          Written by Zaza (DeepSeek)
                          {selected.ai_feedback_at ? ` · ${formatStamp(selected.ai_feedback_at)}` : ""}
                        </span>
                        <Link to="/missions" className="text-link">
                          Open My Missions
                        </Link>
                      </div>
                    </>
                  ) : (
                    <EmptyState
                      compact
                      icon={Sparkles}
                      title="No feedback for this check-in yet."
                      description={
                        selected.entry_date === today
                          ? "Send the form above and Zaza will review this check-in."
                          : "Ask Zaza to review this saved check-in. It will use your missions and check-ins up to that day."
                      }
                      action={
                        <Button
                          variant="light"
                          size="sm"
                          onClick={() => {
                            if (busy) return;
                            void runAnalysis(selected.id);
                          }}
                          disabled={busy}
                        >
                          <Sparkles size={14} aria-hidden="true" />
                          Ask Zaza to review
                        </Button>
                      }
                    />
                  )}
                </>
              )}
            </Card>
          </div>
        </div>

        {/* ---------- Side column ---------- */}
        <aside className="checkin-side">
          <Card tone="stone">
            <CardHead
              eyebrow="Today's plan"
              icon={<Target size={13} aria-hidden="true" />}
              title={missions.length === 0 ? "No missions planned" : `${doneToday} of ${missions.length} missions done`}
            />
            {loading ? (
              <div className="chat__loading" role="status">
                <Spinner size={16} />
              </div>
            ) : missions.length === 0 ? (
              <p className="card__note">
                Nothing was planned for today. You can still report anything you did or missed.
              </p>
            ) : (
              <ul className="checkin-mini-list">
                {missions.map((m) => (
                  <li key={m.id}>
                    <span className={`mini-dot mini-dot--${m.status}`} aria-hidden="true" />
                    <span>
                      {m.title}
                      <em className="checkin-mini-status"> · {m.status.replace("_", " ")}</em>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHead
              eyebrow="Mood & energy"
              icon={<Sparkles size={13} aria-hidden="true" />}
              title="Your trend"
            />
            {loading ? (
              <div className="chat__loading" role="status">
                <Spinner size={16} />
              </div>
            ) : (
              <MoodTrendChart items={history} />
            )}
          </Card>

          <Card>
            <CardHead
              eyebrow="History"
              icon={<ClipboardCheck size={13} aria-hidden="true" />}
              title="Previous check-ins"
            />
            {loading ? (
              <div className="chat__loading" role="status">
                <Spinner size={16} />
              </div>
            ) : visibleHistory.length === 0 ? (
              <EmptyState
                compact
                icon={ClipboardCheck}
                title="No check-ins yet."
                description="Your first check-in will be saved here with Zaza's feedback."
              />
            ) : (
              <div className="history-list">
                {visibleHistory.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`history-item ${selectedId === c.id ? "is-active" : ""}`.trim()}
                    aria-pressed={selectedId === c.id}
                    onClick={() => {
                      setSelectedId(c.id);
                      setAiError(null);
                      scrollToFeedback();
                    }}
                  >
                    <span className="history-item__top">
                      <span className="history-item__date">
                        {c.entry_date === today ? "Today" : formatShortIsoDate(c.entry_date)}
                      </span>
                      <span className="history-item__scores">
                        Mood {c.mood ?? "—"} · Energy {c.energy ?? "—"}
                      </span>
                    </span>
                    <span className="history-item__win">
                      {c.win ? clipText(c.win, 90) : "No completion written"}
                    </span>
                    <span className="history-item__meta">
                      {c.ai_feedback ? (
                        <span className="history-item__tag">
                          <Sparkles size={11} aria-hidden="true" />
                          {MISS_TYPE_LABELS[c.ai_feedback.miss_analysis.type] ?? "Feedback ready"}
                        </span>
                      ) : (
                        <span className="history-item__pending">No Zaza feedback yet</span>
                      )}
                      {c.missed && (
                        <span className="history-item__missed">Missed: {clipText(c.missed, 48)}</span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
