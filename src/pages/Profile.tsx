import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, LogOut, Mail, Moon, Palette, PencilLine, Sparkles, UserRound } from "lucide-react";
import { Avatar } from "../components/Avatar";
import { Button } from "../components/Button";
import { Card, CardHead } from "../components/Card";
import { DoodleNote, PageDoodles } from "../components/Doodles";
import { PageHeader } from "../components/PageHeader";
import { Spinner } from "../components/Spinner";
import { COMPANION_NAME } from "../data/navigation";
import {
  AGE_RANGES,
  AI_TONES,
  CHALLENGE_INTENSITY,
  DAILY_MINUTES,
  OCCUPATIONS,
  labelFor,
  normalizeAnswers,
} from "../data/onboarding";
import { useAuth } from "../lib/auth";
import { getMyPreferences, updateMyPreferences } from "../lib/db";
import type { UserPreferencesPatch } from "../lib/database.types";

const PALETTE = [
  { name: "Warm Cream", hex: "#FDF6E9", note: "Main backgrounds" },
  { name: "Ivory Paper", hex: "#FFFDF7", note: "Cards and calm space" },
  { name: "Cosmic Blue", hex: "#5668A8", note: "Primary accents" },
  { name: "Soft Lavender", hex: "#E7DEF7", note: "Secondary surfaces" },
  { name: "Sunflower Yellow", hex: "#F5C64F", note: "Bright moments" },
  { name: "Zaza Green", hex: "#8FAE97", note: "Grounded accents" },
  { name: "Soft Peach", hex: "#F8C9AD", note: "Warm highlights" },
  { name: "Deep Indigo", hex: "#2E3357", note: "Typography" },
];

type Prefs = {
  checkin: boolean;
  weekly: boolean;
  nudges: boolean;
};

const DEFAULT_PREFS: Prefs = { checkin: true, weekly: true, nudges: false };

/** Maps the three toggles to columns in public.user_preferences. */
function prefPatch(key: keyof Prefs, value: boolean): UserPreferencesPatch {
  if (key === "checkin") return { reminder_checkin: value };
  if (key === "weekly") return { reminder_weekly: value };
  return { gentle_nudges: value };
}

const PREF_ROWS: { key: keyof Prefs; title: string; desc: string }[] = [
  { key: "checkin", title: "Daily check-in reminder", desc: "A soft prompt each evening at 8:00." },
  { key: "weekly", title: "Weekly reflection", desc: "A Sunday note on how your week went." },
  { key: "nudges", title: "Gentle nudges", desc: "A light tap when a mission has been waiting." },
];

export function ProfilePage() {
  const { profile, user, signOut } = useAuth();
  const navigate = useNavigate();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [prefsLoading, setPrefsLoading] = useState(true);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const [savingPref, setSavingPref] = useState<keyof Prefs | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  // Reminder toggles live in public.user_preferences (one row per user).
  useEffect(() => {
    let active = true;
    getMyPreferences()
      .then((row) => {
        if (!active) return;
        if (row) {
          setPrefs({
            checkin: row.reminder_checkin,
            weekly: row.reminder_weekly,
            nudges: row.gentle_nudges,
          });
        }
        setPrefsError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setPrefsError(err instanceof Error ? err.message : "Could not load your preferences.");
      })
      .finally(() => {
        if (active) setPrefsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const answers = normalizeAnswers(profile?.answers);
  const name = (profile?.nickname || answers.nickname || "").trim();
  const email = profile?.email || user?.email || "";

  const occupation =
    answers.occupation === "other"
      ? answers.occupationOther || "Other"
      : labelFor(OCCUPATIONS, answers.occupation);

  const traits = [
    labelFor(AI_TONES, answers.aiTone),
    labelFor(CHALLENGE_INTENSITY, answers.challengeIntensity),
    labelFor(DAILY_MINUTES, answers.dailyMinutes) ? `${labelFor(DAILY_MINUTES, answers.dailyMinutes)} daily` : "",
  ].filter(Boolean);

  const toggle = async (key: keyof Prefs) => {
    if (savingPref) return;
    const next = !prefs[key];
    setPrefs((prev) => ({ ...prev, [key]: next }));
    setSavingPref(key);
    setPrefsError(null);
    try {
      await updateMyPreferences(prefPatch(key, next));
    } catch (err) {
      setPrefs((prev) => ({ ...prev, [key]: !next }));
      setPrefsError(err instanceof Error ? err.message : "Could not save your preference.");
    } finally {
      setSavingPref(null);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    await signOut();
    navigate("/login", { replace: true });
  };

  return (
    <div className="page">
      <PageDoodles variant="profile" />
      <PageHeader
        eyebrow="My Profile"
        title={
          <>
            Make this space <em>yours.</em>
          </>
        }
        description="Your account and the answers Zaza uses to coach you. Edit anything at any time — you will not be asked these questions again."
      />

      <div className="page-flourish">
        <DoodleNote icon="sparkle">make space that feels like you</DoodleNote>
      </div>

      <div className="dash-grid">
        {/* Account */}
        <Card className="col-7">
          <CardHead
            eyebrow="Your account"
            icon={<UserRound size={13} aria-hidden="true" />}
            title="Profile and answers"
            action={
              <span className="account-chip">
                <Mail size={13} aria-hidden="true" />
                {email}
              </span>
            }
          />
          <div className="profile-preview">
            <Avatar name={name} size={64} tone="sage" />
            <div>
              <p className="profile-preview__name">{name || "Your nickname"}</p>
              <p className="profile-preview__meta">{email}</p>
            </div>
          </div>

          <dl className="detail-list">
            <div>
              <dt>Age range</dt>
              <dd>{labelFor(AGE_RANGES, answers.ageRange) || "Not set"}</dd>
            </div>
            <div>
              <dt>Occupation</dt>
              <dd>{occupation || "Not set"}</dd>
            </div>
            <div>
              <dt>Your 2027 vision</dt>
              <dd className="detail-list__quote">
                {answers.vision2027 ? `“${answers.vision2027}”` : "Not set yet"}
              </dd>
            </div>
          </dl>

          <div className="profile-actions">
            <Button to="/onboarding?edit=1" variant="primary">
              <PencilLine size={16} aria-hidden="true" />
              Edit my answers
            </Button>
            <Button variant="ghost" onClick={handleLogout} disabled={loggingOut}>
              {loggingOut ? <Spinner /> : <LogOut size={16} aria-hidden="true" />}
              {loggingOut ? "Logging out…" : "Log out"}
            </Button>
          </div>
          <p className="card__note">Signed in as {email}. Your answers are stored in your account.</p>
        </Card>

        {/* Companion */}
        <Card tone="olive" className="col-5 profile-companion">
          <span className="orb orb--a" aria-hidden="true" />
          <span className="glyph" aria-hidden="true">
            <Sparkles size={22} strokeWidth={1.5} />
          </span>
          <p className="card__eyebrow">Your companion</p>
          <h2 className="card__title">{COMPANION_NAME} adapts to you.</h2>
          <p className="companion-card__text">
            Direct when you need a push, warm when you need a pause. Your accountability answers
            shape how {COMPANION_NAME} speaks to you — edit them any time.
          </p>
          <div className="traits">
            {(traits.length > 0 ? traits : ["Direct", "Warm", "A little playful"]).map((t) => (
              <span key={t} className="trait">
                {t}
              </span>
            ))}
          </div>
        </Card>

        {/* Preferences */}
        <Card className="col-7">
          <CardHead
            eyebrow="Preferences"
            icon={<Bell size={13} aria-hidden="true" />}
            title="Rhythms and reminders"
          />
          <ul className="pref-list">
            {PREF_ROWS.map((row) => (
              <li key={row.key} className="pref-row">
                <div>
                  <p className="pref-row__title">{row.title}</p>
                  <p className="pref-row__desc">{row.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs[row.key]}
                  aria-label={row.title}
                  className={`toggle ${prefs[row.key] ? "is-on" : ""}`.trim()}
                  disabled={prefsLoading || savingPref !== null}
                  aria-busy={savingPref === row.key}
                  onClick={() => void toggle(row.key)}
                >
                  <span className="toggle__thumb" />
                </button>
              </li>
            ))}
          </ul>
          <p className="card__note">
            <Moon size={13} aria-hidden="true" />
            {prefsLoading
              ? "Loading your preferences…"
              : prefsError
                ? prefsError
                : "Saved to your account. Reminder delivery arrives in a later stage."}
          </p>
        </Card>

        {/* Palette */}
        <Card tone="stone" className="col-5">
          <CardHead
            eyebrow="Design"
            icon={<Palette size={13} aria-hidden="true" />}
            title="A palette for everyone"
          />
          <ul className="swatch-list">
            {PALETTE.map((c) => (
              <li key={c.hex} className="swatch-row">
                <span className="swatch" style={{ background: c.hex }} aria-hidden="true" />
                <span className="swatch-row__name">{c.name}</span>
                <span className="swatch-row__hex">{c.hex}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
