import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Button } from "../components/Button";
import { Logo } from "../components/Logo";
import { Spinner } from "../components/Spinner";
import { useAuth } from "../lib/auth";

export function FullPageLoader({ label }: { label: string }) {
  return (
    <div className="loader-screen" role="status" aria-live="polite">
      <Logo tone="dark" />
      <Spinner size={26} />
      <p className="loader-screen__label">{label}</p>
    </div>
  );
}

function ProfileErrorScreen() {
  const { profileError, profileLoading, reloadProfile, signOut } = useAuth();
  return (
    <div className="loader-screen">
      <Logo tone="dark" />
      <div className="loader-screen__card" role="alert">
        <p className="eyebrow">Something is in the way</p>
        <h1 className="loader-screen__title">We could not open your profile.</h1>
        <p className="loader-screen__text">{profileError}</p>
        <div className="loader-screen__actions">
          <Button variant="primary" onClick={() => void reloadProfile()} disabled={profileLoading}>
            {profileLoading ? <Spinner light /> : null}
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

/** Any signed-in user. */
export function RequireAuth() {
  const { loading, session } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader label="Checking your session…" />;
  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

/** Signed-in users who finished onboarding. Others go to the questionnaire. */
export function RequireOnboarded() {
  const { profile, profileLoading, profileError } = useAuth();
  if (!profile) {
    if (profileError && !profileLoading) return <ProfileErrorScreen />;
    return <FullPageLoader label="Opening your space…" />;
  }
  if (!profile.onboarding_completed) return <Navigate to="/onboarding" replace />;
  return <Outlet />;
}

/** /login — signed-in users are sent to the right place straight away. */
export function PublicOnly() {
  const { loading, session, profile, profileError } = useAuth();
  if (loading) return <FullPageLoader label="Checking your session…" />;
  if (!session) return <Outlet />;
  if (!profile && !profileError) return <FullPageLoader label="Opening your space…" />;
  return <Navigate to={profile?.onboarding_completed ? "/" : "/onboarding"} replace />;
}
