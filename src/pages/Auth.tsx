import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Compass,
  Eye,
  EyeOff,
  MailCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { Logo } from "../components/Logo";
import {
  DoodleNote,
  MoonDoodle,
  SparkleDoodle,
  StarDoodle,
  SunflowerDoodle,
  UfoDoodle,
} from "../components/Doodles";
import { Zaza } from "../components/Zaza";
import { useZazaName } from "../lib/zaza";
import { Spinner } from "../components/Spinner";
import { useAuth } from "../lib/auth";
import { isStrongPassword, isValidEmail, passwordChecks } from "../lib/validation";

type Mode = "signin" | "signup";
type FieldErrors = { email?: string; password?: string; confirm?: string };

const POINTS = [
  { icon: Sparkles, text: "Zaza learns how you work, what distracts you and what keeps you going." },
  { icon: Target, text: "A calm plan built around your real days, not an ideal version of them." },
  { icon: Compass, text: "Your 2027 vision stays in view, one small kept promise at a time." },
];

export function AuthPage() {
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const zazaName = useZazaName();

  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const isSignup = mode === "signup";
  const checks = passwordChecks(password);

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    setError(null);
    setFieldErrors({});
    setPassword("");
    setConfirm("");
    setShowPassword(false);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const nextErrors: FieldErrors = {};
    if (!email.trim()) nextErrors.email = "Enter your email address.";
    else if (!isValidEmail(email)) nextErrors.email = "That email address does not look valid.";

    if (isSignup) {
      if (!password) nextErrors.password = "Choose a password.";
      else if (!isStrongPassword(password)) nextErrors.password = "Your password does not meet all three rules yet.";
      if (!confirm) nextErrors.confirm = "Type your password again.";
      else if (confirm !== password) nextErrors.confirm = "The passwords do not match.";
    } else if (!password) {
      nextErrors.password = "Enter your password.";
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      if (isSignup) {
        const result = await signUp(email, password);
        if (result.error) {
          setError(result.error);
        } else if (result.needsEmailConfirmation) {
          setSentTo(email.trim().toLowerCase());
        } else {
          navigate("/onboarding", { replace: true });
        }
      } else {
        const result = await signIn(email, password);
        if (result.error) {
          setError(result.error);
        } else {
          const from = (location.state as { from?: string } | null)?.from;
          const target = from && from.startsWith("/") && !from.startsWith("/login") ? from : "/";
          navigate(target, { replace: true });
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth">
      <aside className="auth__aside">
        <span className="orb orb--b" aria-hidden="true" />
        <MoonDoodle size={42} className="auth__doodle auth__doodle--moon" />
        <SunflowerDoodle size={64} className="auth__doodle auth__doodle--flower" />
        <StarDoodle size={26} className="auth__doodle auth__doodle--star" />
        <SparkleDoodle size={22} className="auth__doodle auth__doodle--sparkle" />
        <UfoDoodle size={54} className="auth__doodle auth__doodle--ufo" />
        <div className="auth__aside-top">
          <Logo tone="light" />
        </div>
        <div className="auth__aside-body">
          <p className="eyebrow auth__aside-kicker">ORBITLY</p>
          <p className="auth__aside-quote">
            Big ambitions do not need more pressure. They need a companion who remembers what you
            said <em>matters.</em>
          </p>
          <ul className="auth__points">
            {POINTS.map((p) => (
              <li key={p.text}>
                <span className="auth__point-icon" aria-hidden="true">
                  <p.icon size={16} strokeWidth={1.6} />
                </span>
                {p.text}
              </li>
            ))}
          </ul>
          <div className="auth__buddy">
            <Zaza pose="happy" size={132} className="auth__zaza" />
            <div className="zaza-bubble zaza-bubble--aside">
              <p className="zaza-bubble__text">
                Hi, I'm {zazaName}! I'll be your little cosmic cheerleader. Let's grow something good.
              </p>
            </div>
          </div>
        </div>
        <DoodleNote icon="sparkle" className="auth__aside-foot">
          small steps, kept daily
        </DoodleNote>
      </aside>

      <main className="auth__main">
        <div className="auth__card">
          {sentTo ? (
            <div className="auth__sent" role="status">
              <span className="auth__sent-icon" aria-hidden="true">
                <MailCheck size={26} strokeWidth={1.5} />
              </span>
              <h1 className="auth__title">
                Check your <em>inbox.</em>
              </h1>
              <p className="auth__desc">
                We sent a confirmation link to <strong>{sentTo}</strong>. Open it to switch on your
                account, then come back and sign in.
              </p>
              <button
                type="button"
                className="btn btn--primary auth__sent-btn"
                onClick={() => {
                  setSentTo(null);
                  switchMode("signin");
                  setEmail(sentTo);
                }}
              >
                Back to sign in
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <>
              <p className="eyebrow">{isSignup ? "Create your account" : "Welcome back"}</p>
              <h1 className="auth__title">
                {isSignup ? (
                  <>
                    Begin your <em>next chapter.</em>
                  </>
                ) : (
                  <>
                    Good to see you <em>again.</em>
                  </>
                )}
              </h1>
              <p className="auth__desc">
                {isSignup
                  ? "One account, a few honest questions, and a companion who learns how you work."
                  : "Sign in to pick up exactly where you left off."}
              </p>

              <div className="auth__tabs" role="tablist" aria-label="Sign in or create account">
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isSignup}
                  className={`tab ${!isSignup ? "is-active" : ""}`.trim()}
                  onClick={() => switchMode("signin")}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSignup}
                  className={`tab ${isSignup ? "is-active" : ""}`.trim()}
                  onClick={() => switchMode("signup")}
                >
                  Create account
                </button>
              </div>

              {error && (
                <div className="form-alert form-alert--error" role="alert">
                  {error}
                </div>
              )}

              <form className="auth__form" onSubmit={onSubmit} noValidate>
                <div className={`field ${fieldErrors.email ? "field--error" : ""}`.trim()}>
                  <label className="field__label" htmlFor="auth-email">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    className="input"
                    placeholder="you@example.com"
                    value={email}
                    autoComplete="email"
                    inputMode="email"
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                    }}
                  />
                  {fieldErrors.email && (
                    <p className="field__error" role="alert">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                <div className={`field ${fieldErrors.password ? "field--error" : ""}`.trim()}>
                  <label className="field__label" htmlFor="auth-password">
                    Password
                  </label>
                  <div className="pw-wrap">
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      className="input pw-input"
                      placeholder={isSignup ? "At least 8 characters" : "Your password"}
                      value={password}
                      autoComplete={isSignup ? "new-password" : "current-password"}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                      }}
                    />
                    <button
                      type="button"
                      className="pw-toggle"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((v) => !v)}
                    >
                      {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="field__error" role="alert">
                      {fieldErrors.password}
                    </p>
                  )}
                  {isSignup && (
                    <ul className="pw-rules" aria-label="Password rules">
                      {checks.map((c) => (
                        <li key={c.id} className={c.ok ? "is-ok" : ""}>
                          {c.ok ? (
                            <Check size={13} strokeWidth={2.2} aria-hidden="true" />
                          ) : (
                            <span className="pw-rules__dot" aria-hidden="true" />
                          )}
                          {c.label}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {isSignup && (
                  <div className={`field ${fieldErrors.confirm ? "field--error" : ""}`.trim()}>
                    <label className="field__label" htmlFor="auth-confirm">
                      Confirm password
                    </label>
                    <input
                      id="auth-confirm"
                      type={showPassword ? "text" : "password"}
                      className="input"
                      placeholder="Type it once more"
                      value={confirm}
                      autoComplete="new-password"
                      onChange={(e) => {
                        setConfirm(e.target.value);
                        if (fieldErrors.confirm) setFieldErrors((p) => ({ ...p, confirm: undefined }));
                      }}
                    />
                    {fieldErrors.confirm && (
                      <p className="field__error" role="alert">
                        {fieldErrors.confirm}
                      </p>
                    )}
                  </div>
                )}

                <button type="submit" className="btn btn--primary auth__submit" disabled={submitting}>
                  {submitting ? <Spinner light /> : null}
                  {submitting
                    ? isSignup
                      ? "Creating your account…"
                      : "Signing in…"
                    : isSignup
                      ? "Create account"
                      : "Sign in"}
                  {!submitting && <ArrowRight size={17} aria-hidden="true" />}
                </button>
              </form>

              <p className="auth__switch">
                {isSignup ? "Already have an account?" : "New here?"}{" "}
                <button type="button" onClick={() => switchMode(isSignup ? "signin" : "signup")}>
                  {isSignup ? "Sign in" : "Create one"}
                </button>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
