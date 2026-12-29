import type { GameId, GameResult, GameStats, UserProgress, UserSettings } from '../types/game';

const STORAGE_KEY = 'mugen-brain-training:v1';
export const DEFAULT_RATING = 1200;

export function getTodayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function levelToBaseRating(level: number): number {
  // Unbounded monotonic scaling: Lv.1 = 1050, Lv.2 = 1200, Lv.3 = 1350, ..., Lv.∞
  const lv = Math.max(1, Math.round(level));
  return 1050 + (lv - 1) * 150;
}

export function createDefaultProgress(): UserProgress {
  return {
    rating: DEFAULT_RATING,
    peakRating: DEFAULT_RATING,
    lastRatingDelta: null,
    totalPlays: 0,
    totalWins: 0,
    totalXp: 0,
    currentStreak: 0,
    bestStreak: 0,
    dailyCounts: {},
    favorites: [],
    gameStats: {},
    settings: {
      soundEnabled: true,
      autoAdvance: true,
      theme: 'dark',
    },
  };
}

export function loadProgress(): UserProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    const defaults = createDefaultProgress();

    // Migrate any pre-rating gameStats smoothly
    const migratedStats: Partial<Record<GameId, GameStats>> = {};
    if (parsed.gameStats && typeof parsed.gameStats === 'object') {
      for (const [id, st] of Object.entries(parsed.gameStats)) {
        if (st) {
          migratedStats[id as GameId] = {
            plays: st.plays ?? 0,
            wins: st.wins ?? 0,
            level: st.level ?? 2,
            rating:
              typeof st.rating === 'number'
                ? st.rating
                : levelToBaseRating(st.level ?? 2),
            xp: st.xp ?? 0,
            bestTimeMs: st.bestTimeMs ?? null,
            recentOutcomes: Array.isArray(st.recentOutcomes) ? st.recentOutcomes : [],
          };
        }
      }
    }

    const rating = typeof parsed.rating === 'number' ? parsed.rating : DEFAULT_RATING;
    const peakRating =
      typeof parsed.peakRating === 'number' ? Math.max(rating, parsed.peakRating) : rating;

    return {
      ...defaults,
      ...parsed,
      rating,
      peakRating,
      lastRatingDelta:
        typeof parsed.lastRatingDelta === 'number' ? parsed.lastRatingDelta : null,
      settings: {
        ...defaults.settings,
        ...(parsed.settings ?? {}),
      },
      dailyCounts: parsed.dailyCounts ?? {},
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      gameStats: migratedStats,
    };
  } catch {
    return createDefaultProgress();
  }
}

export function saveProgress(progress: UserProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function getGameRating(progress: UserProgress, gameId: GameId): number {
  return progress.gameStats[gameId]?.rating ?? progress.rating ?? DEFAULT_RATING;
}

export function getGameLevel(progress: UserProgress, gameId: GameId): number {
  const st = progress.gameStats[gameId];
  return st ? Math.max(1, Math.floor(st.level)) : 1;
}

export function calcSpeedScore(
  level: number,
  timeMs: number,
  correct: boolean
): { points: number; speedMult: number } {
  if (!correct) return { points: 0, speedMult: 0 };
  const timeSec = Math.max(0.2, timeMs / 1000);
  const base = 100 + (Math.max(1, level) - 1) * 25;
  // Continuous speed multiplier: up to 2.00x (<=1s), ~1.50x (~3.5s), ~1.10x (~8s), floor 0.60x
  const rawMult = 0.55 + 1.45 / (1 + Math.max(0, timeSec - 0.8) / 4.5);
  const speedMult = Math.round(Math.max(0.6, Math.min(2.0, rawMult)) * 100) / 100;
  return { points: Math.round(base * speedMult), speedMult };
}

function calcEloDelta(
  currentRating: number,
  problemRating: number,
  correct: boolean,
  timeMs: number,
  kFactor: number
): number {
  const expected = 1 / (1 + Math.pow(10, (problemRating - currentRating) / 400));
  const timeSec = Math.max(0.2, timeMs / 1000);
  const perf = correct
    ? Math.max(0.85, Math.min(1.28, 0.85 + 0.43 / (1 + timeSec / 6)))
    : 0;
  let delta = Math.round(kFactor * (perf - expected));
  if (correct && delta < 2) delta = 2;
  if (!correct && delta > -2) delta = -2;
  return delta;
}

export function recordGameOutcome(
  progress: UserProgress,
  gameId: GameId,
  problemRating: number,
  result: GameResult
): { progress: UserProgress; enrichedResult: GameResult } {
  const today = getTodayKey();
  const prev: GameStats = progress.gameStats[gameId] ?? {
    plays: 0,
    wins: 0,
    level: 1,
    rating: DEFAULT_RATING,
    xp: 0,
    bestTimeMs: null,
    recentOutcomes: [],
  };

  const recent = [...prev.recentOutcomes, result.correct].slice(-6);

  // Absolute Elo rating updates (per-game K=32, overall Brain Rate K=24)
  const gameDelta = calcEloDelta(prev.rating, problemRating, result.correct, result.timeMs, 32);
  const nextGameRating = Math.max(400, prev.rating + gameDelta);

  const globalDelta = calcEloDelta(progress.rating, problemRating, result.correct, result.timeMs, 24);
  const nextGlobalRating = Math.max(400, progress.rating + globalDelta);

  // Clear once -> immediately level up by +1; NEVER decrease level
  const nextLevel = result.correct ? prev.level + 1 : prev.level;

  // Dynamic points based on level & exact solve time in seconds
  const { points: earnedXp, speedMult } = calcSpeedScore(prev.level, result.timeMs, result.correct);
  const nextStreak = result.correct ? progress.currentStreak + 1 : 0;

  const updatedGameStats: GameStats = {
    plays: prev.plays + 1,
    wins: prev.wins + (result.correct ? 1 : 0),
    level: nextLevel,
    rating: nextGameRating,
    xp: prev.xp + earnedXp,
    bestTimeMs:
      result.correct && (prev.bestTimeMs === null || result.timeMs < prev.bestTimeMs)
        ? result.timeMs
        : prev.bestTimeMs,
    recentOutcomes: recent,
  };

  const next: UserProgress = {
    ...progress,
    rating: nextGlobalRating,
    peakRating: Math.max(progress.peakRating, nextGlobalRating),
    lastRatingDelta: globalDelta,
    totalPlays: progress.totalPlays + 1,
    totalWins: progress.totalWins + (result.correct ? 1 : 0),
    totalXp: progress.totalXp + earnedXp,
    currentStreak: nextStreak,
    bestStreak: Math.max(progress.bestStreak, nextStreak),
    dailyCounts: {
      ...progress.dailyCounts,
      [today]: (progress.dailyCounts[today] ?? 0) + 1,
    },
    gameStats: {
      ...progress.gameStats,
      [gameId]: updatedGameStats,
    },
  };

  saveProgress(next);
  return {
    progress: next,
    enrichedResult: {
      ...result,
      score: earnedXp,
      speedMult,
      ratingDelta: globalDelta,
      newRating: nextGlobalRating,
    },
  };
}

export function resetGameProgress(progress: UserProgress, gameId: GameId): UserProgress {
  const nextStats = { ...progress.gameStats };
  delete nextStats[gameId];
  const next: UserProgress = {
    ...progress,
    gameStats: nextStats,
  };
  saveProgress(next);
  return next;
}

export function toggleFavorite(progress: UserProgress, gameId: GameId): UserProgress {
  const exists = progress.favorites.includes(gameId);
  const favorites = exists
    ? progress.favorites.filter((id) => id !== gameId)
    : [...progress.favorites, gameId];
  const next = { ...progress, favorites };
  saveProgress(next);
  return next;
}

export function updateSettings(
  progress: UserProgress,
  patch: Partial<UserSettings>
): UserProgress {
  const next: UserProgress = {
    ...progress,
    settings: {
      ...progress.settings,
      ...patch,
    },
  };
  saveProgress(next);
  return next;
}

// ==========================================================================
// Compact Transfer Save Key (MNT1-<base64url>, supports v1 & v2 payloads)
// ==========================================================================

const SAVE_KEY_PREFIX = 'MNT1-';

interface CompactPayloadV2 {
  v: 2;
  r: [number, number]; // rating, peakRating
  t: [number, number, number, number, number];
  d: Record<string, number>;
  f: GameId[];
  g: Record<string, [number, number, number, number, number | null, number]>; // plays, wins, level, xp, bestTimeMs, rating
  s: [0 | 1, 0 | 1, 0 | 1];
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64url: string): string {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function exportProgressKey(progress: UserProgress): string {
  const recentDays = Object.entries(progress.dailyCounts)
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 30);

  const compactGames: CompactPayloadV2['g'] = {};
  for (const [id, st] of Object.entries(progress.gameStats)) {
    if (st && st.plays > 0) {
      compactGames[id] = [st.plays, st.wins, st.level, st.xp, st.bestTimeMs, st.rating];
    }
  }

  const payload: CompactPayloadV2 = {
    v: 2,
    r: [progress.rating, progress.peakRating],
    t: [
      progress.totalPlays,
      progress.totalWins,
      progress.totalXp,
      progress.currentStreak,
      progress.bestStreak,
    ],
    d: Object.fromEntries(recentDays),
    f: progress.favorites,
    g: compactGames,
    s: [
      progress.settings.soundEnabled ? 1 : 0,
      progress.settings.autoAdvance ? 1 : 0,
      progress.settings.theme === 'light' ? 1 : 0,
    ],
  };

  return SAVE_KEY_PREFIX + toBase64Url(JSON.stringify(payload));
}

export function importProgressKey(
  rawKey: string
): { ok: true; progress: UserProgress } | { ok: false; error: string } {
  const trimmed = rawKey.trim();
  if (!trimmed.startsWith(SAVE_KEY_PREFIX)) {
    return { ok: false, error: 'MNT1- で始まるキーを入力してください' };
  }

  try {
    const jsonStr = fromBase64Url(trimmed.slice(SAVE_KEY_PREFIX.length));
    const parsed = JSON.parse(jsonStr) as Record<string, unknown>;
    const ver = parsed.v;
    const t = parsed.t;

    if (
      (ver !== 1 && ver !== 2) ||
      !Array.isArray(t) ||
      t.length !== 5 ||
      !t.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)
    ) {
      return { ok: false, error: 'キーの形式が正しくありません' };
    }

    const [totalPlays, totalWins, totalXp, currentStreak, bestStreak] = t as number[];
    const rArr = parsed.r;
    const rating =
      Array.isArray(rArr) && typeof rArr[0] === 'number' && Number.isFinite(rArr[0])
        ? Math.max(400, Math.round(rArr[0]))
        : DEFAULT_RATING;
    const peakRating =
      Array.isArray(rArr) && typeof rArr[1] === 'number' && Number.isFinite(rArr[1])
        ? Math.max(rating, Math.round(rArr[1]))
        : rating;

    const gameStats: Partial<Record<GameId, GameStats>> = {};
    const gObj = parsed.g;
    if (gObj && typeof gObj === 'object') {
      for (const [id, tuple] of Object.entries(gObj as Record<string, unknown>)) {
        if (Array.isArray(tuple) && tuple.length >= 4) {
          const [plays, wins, level, xp, bestTimeMs, gRating] = tuple;
          if (
            typeof plays === 'number' &&
            typeof wins === 'number' &&
            typeof level === 'number' &&
            typeof xp === 'number'
          ) {
            const clampedLv = Math.max(1, Math.floor(level));
            gameStats[id as GameId] = {
              plays: Math.max(0, Math.floor(plays)),
              wins: Math.max(0, Math.floor(wins)),
              level: clampedLv,
              rating:
                typeof gRating === 'number' && Number.isFinite(gRating)
                  ? Math.max(400, Math.round(gRating))
                  : levelToBaseRating(clampedLv),
              xp: Math.max(0, Math.floor(xp)),
              bestTimeMs: typeof bestTimeMs === 'number' ? bestTimeMs : null,
              recentOutcomes: [],
            };
          }
        }
      }
    }

    const dailyCounts: Record<string, number> = {};
    const dObj = parsed.d;
    if (dObj && typeof dObj === 'object') {
      for (const [day, cnt] of Object.entries(dObj as Record<string, unknown>)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(day) && typeof cnt === 'number' && cnt >= 0) {
          dailyCounts[day] = Math.floor(cnt);
        }
      }
    }

    const sArr = parsed.s;
    const settings: UserSettings = {
      soundEnabled: Array.isArray(sArr) ? sArr[0] !== 0 : true,
      autoAdvance: Array.isArray(sArr) ? sArr[1] !== 0 : true,
      theme: Array.isArray(sArr) && sArr[2] === 1 ? 'light' : 'dark',
    };

    const fArr = parsed.f;
    const restored: UserProgress = {
      rating,
      peakRating,
      lastRatingDelta: null,
      totalPlays: Math.floor(totalPlays),
      totalWins: Math.floor(totalWins),
      totalXp: Math.floor(totalXp),
      currentStreak: Math.floor(currentStreak),
      bestStreak: Math.floor(bestStreak),
      dailyCounts,
      favorites: Array.isArray(fArr) ? (fArr.filter((x) => typeof x === 'string') as GameId[]) : [],
      gameStats,
      settings,
    };

    saveProgress(restored);
    return { ok: true, progress: restored };
  } catch {
    return { ok: false, error: 'キーを読み込めませんでした' };
  }
}
