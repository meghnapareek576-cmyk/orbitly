import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  GraduationCap,
  Laptop,
  LogOut,
  Plus,
  Rocket,
  Shapes,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { DoodleNote, PageDoodles } from "../components/Doodles";
import { Zaza } from "../components/Zaza";
import { ChipMulti, ChoiceGrid, Field, TagInput } from "../components/FormFields";
import { Logo } from "../components/Logo";
import { Spinner } from "../components/Spinner";
import {
  ACCOUNTABILITY_STYLES,
  AGE_RANGES,
  AI_TONES,
  CHALLENGE_INTENSITY,
  COMPETITIVENESS,
  DAILY_MINUTES,
  DISTRACTIONS,
  GOALS,
  HUMOUR,
  INTERESTS,
  NEVER_JOKE_PRESETS,
  OCCUPATIONS,
  ONBOARDING_STEPS,
  PROCRASTINATION,
  PRODUCTIVE_HOURS,
  SCHEDULES,
  SOCIAL_STYLES,
  normalizeAnswers,
  validateStep,
  type OnboardingAnswers,
  type StepErrors,
} from "../data/onboarding";
import { FullPageLoader } from "../layout/guards";
import { useAuth } from "../lib/auth";

const LAST_STEP = ONBOARDING_STEPS.length - 1;

const OCCUPATION_ICONS: Record<string, LucideIcon> = {
  student: GraduationCap,
  professional: Briefcase,
  entrepreneur: Rocket,
  freelancer: Laptop,
  other: Shapes,
};

function scrollTop() {
  window.scrollTo({ top: 0, behavior: "smooth" });
}

export function OnboardingPage() {
  const { user, profile, profileLoading, profileError, reloadProfile, saveOnboarding, signOut } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isEdit = searchParams.get("edit") === "1";

  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<OnboardingAnswers>(() => normalizeAnswers(profile?.answers));
  const [errors, setErrors] = useState<StepErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const hydratedFor = useRef<string | null>(profile ? profile.id : null);

  // Fill the form once the profile arrives (it may still be loading on first mount).
  useEffect(() => {
    if (profile && hydratedFor.current !== profile.id) {
      hydratedFor.current = profile.id;
      setAnswers(normalizeAnswers(profile.answers));
    }
  }, [profile]);

  if (!profile) {
    if (profileError && !profileLoading) {
      return (
        <div className="loader-screen">
          <Logo tone="dark" />
          <div className="loader-screen__card" role="alert">
            <p className="eyebrow">Something is in the way</p>
            <h1 className="loader-screen__title">We could not load your profile.</h1>
            <p className="loader-screen__text">{profileError}</p>
            <div className="loader-screen__actions">
              <Button variant="primary" onClick={() => void reloadProfile()} disabled={profileLoading}>
                Try again
              </Button>
              <Button variant="ghost" onClick={() => void signOut()}>
                Log out
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return <FullPageLoader label="Opening your space…" />;
  }

  // Completed users never see the questions again unless they choose to edit.
  if (profile.onboarding_completed && !isEdit) return <Navigate to="/" replace />;

  const set = <K extends keyof OnboardingAnswers>(key: K, value: OnboardingAnswers[K]) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const exit = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  const goNext = async () => {
    setSaveError(null);
    const stepErrors = validateStep(step, answers);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      scrollTop();
      return;
    }
    if (step < LAST_STEP) {
      setErrors({});
      setStep(step + 1);
      scrollTop();
      return;
    }
    setSaving(true);
    const { error } = await saveOnboarding(answers, { complete: true });
    setSaving(false);
    if (error) {
      setSaveError(error);
      scrollTop();
      return;
    }
    navigate(isEdit ? "/profile" : "/", { replace: true });
  };

  const goBack = () => {
    setSaveError(null);
    setErrors({});
    if (step === 0) {
      if (isEdit) navigate("/profile");
      else void exit();
      return;
    }
    setStep(step - 1);
    scrollTop();
  };

  const presetNever = NEVER_JOKE_PRESETS.map((o) => o.value);
  const customNever = answers.neverJokeAbout.filter((v) => !presetNever.includes(v));
  const progress = ((step + 1) / ONBOARDING_STEPS.length) * 100;

  const renderStep = () => {
    switch (step) {
      case 0:
        return (
          <>
            <Field label="Nickname" htmlFor="ob-nickname" hint="What should Zaza call you?" error={errors.nickname}>
              <input
                id="ob-nickname"
                className="input"
                value={answers.nickname}
                placeholder="e.g. Sam, Jo, Captain"
                autoComplete="nickname"
                maxLength={40}
                onChange={(e) => set("nickname", e.target.value)}
              />
            </Field>
            <ChoiceGrid
              label="Age range"
              optional
              options={AGE_RANGES}
              value={answers.ageRange}
              onChange={(v) => set("ageRange", v)}
              columns={3}
            />
            <ChoiceGrid
              label="Occupation"
              options={OCCUPATIONS.map((o) => ({ ...o, icon: OCCUPATION_ICONS[o.value] }))}
              value={answers.occupation}
              onChange={(v) => set("occupation", v)}
              columns={3}
              error={errors.occupation}
            />
            {answers.occupation === "other" && (
              <Field label="Your occupation" htmlFor="ob-occupation-other" error={errors.occupationOther}>
                <input
                  id="ob-occupation-other"
                  className="input"
                  value={answers.occupationOther}
                  placeholder="In a word or two"
                  maxLength={60}
                  onChange={(e) => set("occupationOther", e.target.value)}
                />
              </Field>
            )}
          </>
        );

      case 1:
        return (
          <>
            <div className="field-row">
              <Field label="Wake-up time" htmlFor="ob-wake" error={errors.wakeTime}>
                <input
                  id="ob-wake"
                  type="time"
                  className="input"
                  value={answers.wakeTime}
                  onChange={(e) => set("wakeTime", e.target.value)}
                />
              </Field>
              <Field label="Sleep time" htmlFor="ob-sleep" error={errors.sleepTime}>
                <input
                  id="ob-sleep"
                  type="time"
                  className="input"
                  value={answers.sleepTime}
                  onChange={(e) => set("sleepTime", e.target.value)}
                />
              </Field>
            </div>
            <ChoiceGrid
              label="Work or study schedule"
              options={SCHEDULES}
              value={answers.schedule}
              onChange={(v) => set("schedule", v)}
              columns={2}
              error={errors.schedule}
            />
            <ChoiceGrid
              label="Available productive hours each day"
              hint="Be honest — not aspirational."
              options={PRODUCTIVE_HOURS}
              value={answers.productiveHours}
              onChange={(v) => set("productiveHours", v)}
              columns={4}
              error={errors.productiveHours}
            />
          </>
        );

      case 2:
        return (
          <>
            <ChoiceGrid
              label="Introvert, extrovert or ambivert?"
              options={SOCIAL_STYLES}
              value={answers.socialStyle}
              onChange={(v) => set("socialStyle", v)}
              columns={3}
              error={errors.socialStyle}
            />
            <ChoiceGrid
              label="Your kind of humour"
              options={HUMOUR}
              value={answers.humour}
              onChange={(v) => set("humour", v)}
              columns={3}
              error={errors.humour}
            />
            <ChoiceGrid
              label="Preferred accountability style"
              options={ACCOUNTABILITY_STYLES}
              value={answers.accountabilityStyle}
              onChange={(v) => set("accountabilityStyle", v)}
              columns={3}
              error={errors.accountabilityStyle}
            />
            <ChoiceGrid
              label="How competitive are you?"
              options={COMPETITIVENESS}
              value={answers.competitiveness}
              onChange={(v) => set("competitiveness", v)}
              columns={2}
              error={errors.competitiveness}
            />
            <ChipMulti
              label="How does procrastination show up for you?"
              hint="Choose all that apply"
              options={PROCRASTINATION}
              values={answers.procrastination}
              onChange={(v) => set("procrastination", v)}
              error={errors.procrastination}
            />
            <ChipMulti
              label="What usually pulls you away?"
              hint="Choose all that apply"
              options={DISTRACTIONS}
              values={answers.distractions}
              onChange={(v) => set("distractions", v)}
              error={errors.distractions}
            />
            <Field label="Any other distraction?" htmlFor="ob-distraction-other" optional>
              <input
                id="ob-distraction-other"
                className="input"
                value={answers.distractionOther}
                placeholder="e.g. Late-night research rabbit holes"
                maxLength={120}
                onChange={(e) => set("distractionOther", e.target.value)}
              />
            </Field>
          </>
        );

      case 3:
        return (
          <>
            <ChipMulti
              label="Interests"
              hint="Choose all that apply"
              options={INTERESTS}
              values={answers.interests}
              onChange={(v) => set("interests", v)}
              error={errors.interests}
            />
            <Field label="Add your own" htmlFor="ob-custom-interests" optional>
              <TagInput
                id="ob-custom-interests"
                values={answers.customInterests}
                onChange={(v) => set("customInterests", v)}
                placeholder="e.g. Cooking, chess, photography"
                addLabel="Add"
              />
            </Field>
          </>
        );

      case 4:
        return (
          <>
            <ChipMulti
              label="Goals"
              hint="Choose all that apply"
              options={GOALS}
              values={answers.goals}
              onChange={(v) => set("goals", v)}
              error={errors.goals}
            />

            {GOALS.filter((g) => answers.goals.includes(g.value)).map((g) => (
              <div key={g.value} className="goal-detail">
                <label className="goal-detail__label" htmlFor={`goal-${g.value}`}>
                  <span className="goal-detail__mark" aria-hidden="true" />
                  {g.label}
                </label>
                <textarea
                  id={`goal-${g.value}`}
                  className="input input--area"
                  rows={2}
                  maxLength={300}
                  placeholder={`What does ${g.label.toLowerCase()} look like for you this year?`}
                  value={answers.goalDescriptions[g.value] ?? ""}
                  onChange={(e) =>
                    set("goalDescriptions", { ...answers.goalDescriptions, [g.value]: e.target.value })
                  }
                />
              </div>
            ))}

            <div className="custom-goals">
              <div className="field__top">
                <span className="field__label">Your own goals</span>
                <span className="field__hint">Optional</span>
              </div>
              {answers.customGoals.map((goal, i) => (
                <div key={i} className="goal-detail">
                  <div className="goal-detail__head">
                    <input
                      className="input"
                      aria-label={`Custom goal ${i + 1} title`}
                      placeholder="Goal title"
                      maxLength={60}
                      value={goal.title}
                      onChange={(e) => {
                        const next = answers.customGoals.map((g, j) =>
                          j === i ? { ...g, title: e.target.value } : g,
                        );
                        set("customGoals", next);
                      }}
                    />
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Remove custom goal ${i + 1}`}
                      onClick={() => set("customGoals", answers.customGoals.filter((_, j) => j !== i))}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                  <textarea
                    className="input input--area"
                    rows={2}
                    maxLength={300}
                    aria-label={`Custom goal ${i + 1} description`}
                    placeholder="What does reaching it look like?"
                    value={goal.description}
                    onChange={(e) => {
                      const next = answers.customGoals.map((g, j) =>
                        j === i ? { ...g, description: e.target.value } : g,
                      );
                      set("customGoals", next);
                    }}
                  />
                </div>
              ))}
              <button
                type="button"
                className="add-goal"
                onClick={() => set("customGoals", [...answers.customGoals, { title: "", description: "" }])}
              >
                <Plus size={15} aria-hidden="true" />
                Add a custom goal
              </button>
            </div>
          </>
        );

      case 5:
        return (
          <Field
            label="Your promise to yourself"
            htmlFor="ob-vision-2027"
            hint={`${answers.vision2027.length}/1200`}
            error={errors.vision2027}
          >
            <textarea
              id="ob-vision-2027"
              className="input input--area input--vision"
              rows={6}
              maxLength={1200}
              placeholder="By December 2027, I want to…"
              value={answers.vision2027}
              onChange={(e) => set("vision2027", e.target.value)}
              autoFocus
            />
          </Field>
        );

      case 6:
        return (
          <Field
            label="The 5–10 year picture"
            htmlFor="ob-long-term"
            hint={`${answers.longTermVision.length}/1200`}
            error={errors.longTermVision}
          >
            <textarea
              id="ob-long-term"
              className="input input--area input--vision"
              rows={6}
              maxLength={1200}
              placeholder="In ten years, a normal Tuesday looks like…"
              value={answers.longTermVision}
              onChange={(e) => set("longTermVision", e.target.value)}
              autoFocus
            />
          </Field>
        );

      case 7:
        return (
          <>
            <ChoiceGrid
              label="Challenge intensity"
              hint="How hard should Zaza push?"
              options={CHALLENGE_INTENSITY}
              value={answers.challengeIntensity}
              onChange={(v) => set("challengeIntensity", v)}
              columns={2}
              error={errors.challengeIntensity}
            />
            <ChoiceGrid
              label="Preferred AI communication style"
              options={AI_TONES}
              value={answers.aiTone}
              onChange={(v) => set("aiTone", v)}
              columns={2}
              error={errors.aiTone}
            />
            <ChoiceGrid
              label="Time you can give Zaza each day"
              options={DAILY_MINUTES}
              value={answers.dailyMinutes}
              onChange={(v) => set("dailyMinutes", v)}
              columns={4}
              error={errors.dailyMinutes}
            />
            <ChipMulti
              label="Topics Zaza must never joke about"
              optional
              hint="Choose any. Add your own below."
              options={NEVER_JOKE_PRESETS}
              values={answers.neverJokeAbout}
              onChange={(v) => set("neverJokeAbout", v)}
            />
            <Field label="Add your own" htmlFor="ob-never-custom" optional>
              <TagInput
                id="ob-never-custom"
                values={customNever}
                onChange={(custom) =>
                  set("neverJokeAbout", [
                    ...answers.neverJokeAbout.filter((v) => presetNever.includes(v)),
                    ...custom,
                  ])
                }
                placeholder="e.g. My football team"
                addLabel="Add"
              />
            </Field>
          </>
        );

      default:
        return null;
    }
  };

  const meta = ONBOARDING_STEPS[step];

  return (
    <div className="onb">
      <PageDoodles variant="onboarding" />
      <header className="onb__top">
        <Logo tone="dark" />
        <div className="onb__user">
          <span className="onb__email">{user?.email}</span>
          <button
            type="button"
            className="onb__exit"
            onClick={() => (isEdit ? navigate("/profile") : void exit())}
          >
            {isEdit ? (
              "Back to profile"
            ) : (
              <>
                <LogOut size={14} aria-hidden="true" />
                Log out
              </>
            )}
          </button>
        </div>
      </header>

      <div className="onb__progress">
        <div className="onb__meta">
          <span>
            {isEdit ? "Editing your answers" : "Setting up your space"} · Step {step + 1} of{" "}
            {ONBOARDING_STEPS.length}
          </span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div
          className="onb__bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={ONBOARDING_STEPS.length}
          aria-valuenow={step + 1}
          aria-label="Onboarding progress"
        >
          <span style={{ width: `${progress}%` }} />
        </div>
        <ol className="onb__dots">
          {ONBOARDING_STEPS.map((s, i) => (
            <li
              key={s.short}
              className={`${i < step ? "is-done" : ""} ${i === step ? "is-current" : ""}`.trim()}
              aria-current={i === step ? "step" : undefined}
            >
              <span>{i + 1}</span>
              <em>{s.short}</em>
            </li>
          ))}
        </ol>
      </div>

      <Card className="onb__card">
        <Zaza pose="curious" size={92} className="onb__zaza" />
        <p className="eyebrow">{meta.eyebrow}</p>
        <h1 className="onb__title">{meta.title}</h1>
        <p className="onb__desc">{meta.description}</p>

        {saveError && (
          <div className="form-alert form-alert--error onb__alert" role="alert">
            {saveError}
          </div>
        )}

        <form
          className="onb__form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!saving) void goNext();
          }}
          noValidate
        >
          <div className="onb__fields" key={step}>
            {renderStep()}
          </div>

          <div className="onb__nav">
            <Button variant="ghost" onClick={goBack} disabled={saving}>
              <ArrowLeft size={16} aria-hidden="true" />
              {step === 0 ? (isEdit ? "Cancel" : "Back") : "Back"}
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? <Spinner light /> : null}
              {saving
                ? "Saving your answers…"
                : step === LAST_STEP
                  ? isEdit
                    ? "Save changes"
                    : "Finish and enter"
                  : "Continue"}
              {!saving && <ArrowRight size={16} aria-hidden="true" />}
            </Button>
          </div>
        </form>
      </Card>

      <div className="onb__notes">
        <DoodleNote icon="sunflower">there are no wrong answers — just honest ones</DoodleNote>
      </div>
      <p className="onb__foot">Your answers stay private to your account. You can edit them any time from your profile.</p>
    </div>
  );
}
