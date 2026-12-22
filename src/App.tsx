import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { PublicOnly, RequireAuth, RequireOnboarded } from "./layout/guards";
import { AppLayout } from "./layout/AppLayout";
import { CosmicBackdrop } from "./components/Doodles";
import { AuthProvider, isSupabaseConfigured } from "./lib/auth";
import { AuthPage } from "./pages/Auth";
import { CheckInPage } from "./pages/CheckIn";
import { CompanionPage } from "./pages/Companion";
import { DashboardPage } from "./pages/Dashboard";
import { MissionsPage } from "./pages/Missions";
import { OnboardingPage } from "./pages/Onboarding";
import { ProfilePage } from "./pages/Profile";
import { ProgressPage } from "./pages/Progress";
import { SetupRequired } from "./pages/SetupRequired";
import { VisionBoardPage } from "./pages/VisionBoard";

export default function App() {
  // No fake sign-in: without Supabase keys, show the exact setup steps.
  if (!isSupabaseConfigured)
    return (
      <>
        <CosmicBackdrop />
        <SetupRequired />
      </>
    );

  return (
    <AuthProvider>
      <CosmicBackdrop />
      <BrowserRouter>
        <Routes>
          <Route element={<PublicOnly />}>
            <Route path="/login" element={<AuthPage />} />
          </Route>

          <Route element={<RequireAuth />}>
            <Route path="/onboarding" element={<OnboardingPage />} />
            <Route element={<RequireOnboarded />}>
              <Route element={<AppLayout />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/missions" element={<MissionsPage />} />
                <Route path="/checkin" element={<CheckInPage />} />
                <Route path="/companion" element={<CompanionPage />} />
                <Route path="/progress" element={<ProgressPage />} />
                <Route path="/vision-board" element={<VisionBoardPage />} />
                <Route path="/profile" element={<ProfilePage />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
