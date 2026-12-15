import { UserProgress } from './types';

const STORAGE_KEY = 'bounty100_os_a3_v1';

export function defaultProgress(): UserProgress {
  return {
    clearedIds: [],
    redemptionIds: [],
    deaths: 0,
    streak: 0,
    bestStreak: 0,
    simulatorInteracted: [],
    bossBestScores: {},
    killRunBest: null,
    muted: false,
    sessionStartMs: Date.now(),
  };
}

export function loadProgress(): UserProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProgress();
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    return { ...defaultProgress(), ...parsed };
  } catch {
    return defaultProgress();
  }
}

export function saveProgress(p: UserProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore quota errors
  }
}

export function resetProgress(): UserProgress {
  const fresh = defaultProgress();
  saveProgress(fresh);
  return fresh;
}
