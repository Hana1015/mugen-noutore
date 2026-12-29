import { GAME_MAP, GAMES } from './catalog';
import { getGameLevel, getGameRating, levelToBaseRating } from './storage';
import type { FeedItem, GameId, StreamFilter, UserProgress } from '../types/game';

let uidCounter = 1;

function nextSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff) + 1;
}

export function getCandidateGames(filter: StreamFilter, progress: UserProgress): GameId[] {
  if (filter.type === 'game') {
    return [filter.gameId];
  }
  if (filter.type === 'domain') {
    return GAMES.filter((g) => g.domain === filter.domain).map((g) => g.id);
  }
  if (filter.type === 'era') {
    return GAMES.filter((g) => g.era === filter.era).map((g) => g.id);
  }
  if (filter.type === 'favorites') {
    const validFavs = progress.favorites.filter((id) => Boolean(GAME_MAP[id]));
    return validFavs.length > 0 ? validFavs : GAMES.map((g) => g.id);
  }
  return GAMES.map((g) => g.id);
}

/**
 * Uses the exact per-game level (Lv.1..∞, strictly rising on every clear, never dropping).
 */
export function buildCardDifficulty(
  progress: UserProgress,
  gameId: GameId
): { level: number; problemRating: number } {
  const level = getGameLevel(progress, gameId);
  const gameRating = getGameRating(progress, gameId);
  const levelBase = levelToBaseRating(level);
  const problemRating = Math.max(850, Math.round((levelBase * 0.7 + gameRating * 0.3)));

  return { level, problemRating };
}

export function generateNextFeedItem(
  existing: FeedItem[],
  filter: StreamFilter,
  progress: UserProgress,
  forcedGameId?: GameId
): FeedItem {
  if (forcedGameId) {
    const { level, problemRating } = buildCardDifficulty(progress, forcedGameId);
    return {
      uid: `card-${Date.now()}-${uidCounter++}`,
      gameId: forcedGameId,
      seed: nextSeed(),
      level,
      problemRating,
    };
  }

  const candidates = getCandidateGames(filter, progress);
  if (candidates.length === 1) {
    const id = candidates[0];
    const { level, problemRating } = buildCardDifficulty(progress, id);
    return {
      uid: `card-${Date.now()}-${uidCounter++}`,
      gameId: id,
      seed: nextSeed(),
      level,
      problemRating,
    };
  }

  const recentGames = existing.slice(-4).map((item) => item.gameId);
  const lastDomain =
    existing.length > 0 ? (GAME_MAP[existing[existing.length - 1].gameId]?.domain ?? null) : null;
  const secondLastDomain =
    existing.length > 1 ? (GAME_MAP[existing[existing.length - 2].gameId]?.domain ?? null) : null;

  const weights = candidates.map((id) => {
    let w = 10;
    if (recentGames.includes(id)) {
      w *= id === recentGames[recentGames.length - 1] ? 0.02 : 0.18;
    }
    const domain = GAME_MAP[id].domain;
    if (filter.type === 'all' || filter.type === 'era' || filter.type === 'favorites') {
      if (domain === lastDomain) w *= 0.15;
      else if (domain === secondLastDomain) w *= 0.55;
    }
    const plays = progress.gameStats[id]?.plays ?? 0;
    if (plays === 0) w *= 1.8;
    else if (plays < 3) w *= 1.25;
    return w;
  });

  const total = weights.reduce((acc, v) => acc + v, 0);
  let r = Math.random() * total;
  let chosen = candidates[0];
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) {
      chosen = candidates[i];
      break;
    }
  }

  const { level, problemRating } = buildCardDifficulty(progress, chosen);
  return {
    uid: `card-${Date.now()}-${uidCounter++}`,
    gameId: chosen,
    seed: nextSeed(),
    level,
    problemRating,
  };
}

export function generateFeedBatch(
  existing: FeedItem[],
  count: number,
  filter: StreamFilter,
  progress: UserProgress,
  firstGameId?: GameId
): FeedItem[] {
  const result = [...existing];
  const created: FeedItem[] = [];
  for (let i = 0; i < count; i++) {
    const item = generateNextFeedItem(
      result,
      filter,
      progress,
      i === 0 ? firstGameId : undefined
    );
    result.push(item);
    created.push(item);
  }
  return created;
}
