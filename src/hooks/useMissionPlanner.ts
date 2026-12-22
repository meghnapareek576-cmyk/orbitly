import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AiApiError, generateMissions, type PlanAdaptation } from "../lib/ai";
import { getMyStats, listMyMissions } from "../lib/db";
import type { MissionRow, UserStatsRow } from "../lib/database.types";
import { addDaysToIso, mondayOfIso, todayLocalIso } from "../lib/utils";

/** Days whose plan was already requested in this browser session (prevents auto-generate loops). */
const autoAttempted = new Set<string>();

function errorText(error: unknown): string {
  if (error instanceof AiApiError || error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

function isOpen(mission: MissionRow): boolean {
  return mission.status === "planned" || mission.status === "in_progress" || mission.status === "rescheduled";
}

function sortByOrder(a: MissionRow, b: MissionRow): number {
  return a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at);
}

/**
 * Shared mission planner state for the Dashboard and My Missions pages.
 * Loads the user's missions and stats, builds today's plan with DeepSeek
 * automatically when today has none, and exposes actions to regenerate or refresh.
 */
export function useMissionPlanner() {
  const today = useMemo(() => todayLocalIso(), []);
  const [all, setAll] = useState<MissionRow[]>([]);
  const [stats, setStats] = useState<UserStatsRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [adaptation, setAdaptation] = useState<PlanAdaptation | null>(null);
  const [xpNotice, setXpNotice] = useState<string | null>(null);
  const mounted = useRef(true);
  const xpTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadAll = useCallback(async (): Promise<MissionRow[]> => {
    const [missions, myStats] = await Promise.all([listMyMissions(100), getMyStats()]);
    if (mounted.current) {
      setAll(missions);
      setStats(myStats);
    }
    return missions;
  }, []);

  const runGeneration = useCallback(
    async (replace: boolean): Promise<boolean> => {
      setGenerating(true);
      setPlanError(null);
      try {
        const response = await generateMissions({ date: today, replace });
        if (mounted.current) setAdaptation(response.adaptation);
        await loadAll();
        return true;
      } catch (error) {
        if (mounted.current) setPlanError(errorText(error));
        return false;
      } finally {
        if (mounted.current) setGenerating(false);
      }
    },
    [today, loadAll],
  );

  useEffect(() => {
    mounted.current = true;
    (async () => {
      try {
        const missions = await loadAll();
        if (!mounted.current) return;
        setLoadError(null);
        const hasToday = missions.some((m) => m.mission_date === today);
        if (!hasToday && !autoAttempted.has(today)) {
          autoAttempted.add(today);
          await runGeneration(true);
        }
      } catch (error) {
        if (mounted.current) setLoadError(errorText(error));
      } finally {
        if (mounted.current) setLoading(false);
      }
    })();
    return () => {
      mounted.current = false;
      if (xpTimer.current) clearTimeout(xpTimer.current);
    };
  }, [today, loadAll, runGeneration]);

  const refresh = useCallback(async () => {
    try {
      await loadAll();
      setLoadError(null);
    } catch (error) {
      setLoadError(errorText(error));
    }
  }, [loadAll]);

  const retryLoad = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    await refresh();
    if (mounted.current) setLoading(false);
  }, [refresh]);

  const awardXp = useCallback((amount: number) => {
    setXpNotice(`+${amount} XP earned. Nice follow-through.`);
    if (xpTimer.current) clearTimeout(xpTimer.current);
    xpTimer.current = setTimeout(() => {
      if (mounted.current) setXpNotice(null);
    }, 4500);
  }, []);

  const todayMissions = useMemo(
    () => all.filter((m) => m.mission_date === today).sort(sortByOrder),
    [all, today],
  );
  const openToday = useMemo(() => todayMissions.filter(isOpen), [todayMissions]);
  const pendingMissions = useMemo(
    () =>
      all
        .filter((m) => m.mission_date < today && isOpen(m))
        .sort((a, b) => a.mission_date.localeCompare(b.mission_date) || sortByOrder(a, b)),
    [all, today],
  );
  const upcomingMissions = useMemo(
    () =>
      all
        .filter((m) => m.mission_date > today && isOpen(m))
        .sort((a, b) => a.mission_date.localeCompare(b.mission_date) || sortByOrder(a, b)),
    [all, today],
  );
  const completedMissions = useMemo(
    () =>
      all
        .filter((m) => m.status === "completed")
        .sort((a, b) => (b.completed_at ?? b.mission_date).localeCompare(a.completed_at ?? a.mission_date)),
    [all],
  );

  /** Completion percent per weekday (Monday first) for the current week. */
  const weekProgress = useMemo(() => {
    const monday = mondayOfIso(today);
    const values: number[] = [];
    let weekCompleted = 0;
    let weekTotal = 0;
    for (let i = 0; i < 7; i += 1) {
      const day = addDaysToIso(monday, i);
      const dayMissions = all.filter((m) => m.mission_date === day && m.status !== "cancelled");
      const done = dayMissions.filter((m) => m.status === "completed").length;
      weekCompleted += done;
      weekTotal += dayMissions.length;
      values.push(dayMissions.length > 0 ? Math.round((done / dayMissions.length) * 100) : 0);
    }
    return { values, weekCompleted, weekTotal };
  }, [all, today]);

  const todayTotal = todayMissions.filter((m) => m.status !== "cancelled").length;
  const todayCompleted = todayMissions.filter((m) => m.status === "completed").length;
  const todayPercent = todayTotal > 0 ? Math.round((todayCompleted / todayTotal) * 100) : 0;

  return {
    today,
    all,
    stats,
    loading,
    generating,
    loadError,
    planError,
    adaptation,
    xpNotice,
    todayMissions,
    openToday,
    pendingMissions,
    upcomingMissions,
    completedMissions,
    todayTotal,
    todayCompleted,
    todayPercent,
    weekProgress,
    generatePlan: runGeneration,
    refresh,
    retryLoad,
    awardXp,
  };
}

export type MissionPlanner = ReturnType<typeof useMissionPlanner>;
