export type DomainId = 'calculation' | 'spatial' | 'logic';

export type GameId = string;

export type OriginEra = '古' | '近' | '今';
export type OriginRegion = '東' | '西' | '東西';

export interface DomainInfo {
  id: DomainId;
  name: string;
  shortKanji: string;
  english: string;
  description: string;
  color: string;
  softBg: string;
  mapX: number;
  mapY: number;
}

export interface GameMeta {
  id: GameId;
  engine: string;
  variant: string;
  title: string;
  domain: DomainId;
  era: OriginEra;
  region: OriginRegion;
  originLabel: string;
  trivia: string;
  instruction: string;
}

export interface GameResult {
  correct: boolean;
  score: number;
  timeMs: number;
  detail?: string;
  ratingDelta?: number;
  newRating?: number;
  speedMult?: number;
}

export interface GameProps {
  seed: number;
  level: number;
  variant?: string;
  isActive: boolean;
  onComplete: (result: GameResult) => void;
}

export interface FeedItem {
  uid: string;
  gameId: GameId;
  seed: number;
  level: number;
  problemRating: number;
  completed?: GameResult;
}

export type StreamFilter =
  | { type: 'all' }
  | { type: 'domain'; domain: DomainId }
  | { type: 'game'; gameId: GameId }
  | { type: 'favorites' }
  | { type: 'era'; era: OriginEra };

export interface GameStats {
  plays: number;
  wins: number;
  level: number;
  rating: number;
  xp: number;
  bestTimeMs: number | null;
  recentOutcomes: boolean[];
}

export interface UserSettings {
  soundEnabled: boolean;
  autoAdvance: boolean;
  theme: 'dark' | 'light';
}

export interface UserProgress {
  rating: number;
  peakRating: number;
  lastRatingDelta: number | null;
  totalPlays: number;
  totalWins: number;
  totalXp: number;
  currentStreak: number;
  bestStreak: number;
  dailyCounts: Record<string, number>;
  favorites: GameId[];
  gameStats: Partial<Record<GameId, GameStats>>;
  settings: UserSettings;
}
