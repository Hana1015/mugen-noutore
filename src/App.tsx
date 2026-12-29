import { useCallback, useEffect, useState } from 'react';
import {
  Compass,
  FastForward,
  Infinity as InfinityIcon,
  KeyRound,
  Moon,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { buildCardDifficulty, generateFeedBatch } from './engine/feedEngine';
import { sound } from './engine/sound';
import {
  getTodayKey,
  loadProgress,
  recordGameOutcome,
  resetGameProgress,
  toggleFavorite,
  updateSettings,
} from './engine/storage';
import { TimelineFeed } from './components/TimelineFeed';
import { TopographyMap } from './components/TopographyMap';
import { SaveKeyPopover } from './components/SaveKeyPopover';
import type { FeedItem, GameId, GameResult, StreamFilter, UserProgress } from './types/game';

type ViewMode = 'timeline' | 'topography';

export function App() {
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());
  const [viewMode, setViewMode] = useState<ViewMode>('timeline');
  const [filter, setFilter] = useState<StreamFilter>({ type: 'all' });
  const [mapFocusGame, setMapFocusGame] = useState<GameId | null>(null);
  const [saveKeyOpen, setSaveKeyOpen] = useState(false);

  const [feedItems, setFeedItems] = useState<FeedItem[]>(() =>
    generateFeedBatch([], 8, { type: 'all' }, loadProgress())
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', progress.settings.theme);
    sound.setEnabled(progress.settings.soundEnabled);
  }, [progress.settings.theme, progress.settings.soundEnabled]);

  const handleNeedMore = useCallback(() => {
    setFeedItems((prev) => {
      const more = generateFeedBatch(prev, 6, filter, progress);
      const merged = [...prev, ...more];
      return merged.length > 80 ? merged.slice(-60) : merged;
    });
  }, [filter, progress]);

  const handleCardComplete = useCallback(
    (uid: string, gameId: GameId, problemRating: number, result: GameResult) => {
      setProgress((prev) => {
        const { progress: nextProgress, enrichedResult } = recordGameOutcome(
          prev,
          gameId,
          problemRating,
          result
        );
        setFeedItems((items) => {
          const completedIdx = items.findIndex((it) => it.uid === uid);
          return items.map((item, idx) => {
            if (item.uid === uid) {
              return { ...item, completed: enrichedResult };
            }
            if (completedIdx !== -1 && idx > completedIdx && !item.completed) {
              const tuned = buildCardDifficulty(nextProgress, item.gameId);
              return { ...item, level: tuned.level, problemRating: tuned.problemRating };
            }
            return item;
          });
        });
        return nextProgress;
      });
    },
    []
  );

  const handleRetryCard = useCallback((uid: string) => {
    setProgress((curProgress) => {
      setFeedItems((items) =>
        items.map((item) => {
          if (item.uid !== uid) return item;
          const tuned = buildCardDifficulty(curProgress, item.gameId);
          return {
            ...item,
            seed: Math.floor(Math.random() * 0x7fffffff) + 1,
            level: tuned.level,
            problemRating: tuned.problemRating,
            completed: undefined,
          };
        })
      );
      return curProgress;
    });
  }, []);

  const handleResetGame = useCallback((gameId: GameId) => {
    sound.tap();
    setProgress((prev) => {
      const nextProgress = resetGameProgress(prev, gameId);
      setFeedItems((items) =>
        items.map((item) => {
          if (item.gameId !== gameId) return item;
          const tuned = buildCardDifficulty(nextProgress, gameId);
          return {
            ...item,
            seed: Math.floor(Math.random() * 0x7fffffff) + 1,
            level: tuned.level,
            problemRating: tuned.problemRating,
            completed: undefined,
          };
        })
      );
      return nextProgress;
    });
  }, []);

  const handleToggleFavorite = useCallback((gameId: GameId) => {
    sound.tap();
    setProgress((prev) => toggleFavorite(prev, gameId));
  }, []);

  const handleStartTimeline = useCallback(
    (nextFilter: StreamFilter, startGameId?: GameId) => {
      sound.tap();
      setFilter(nextFilter);
      setFeedItems(generateFeedBatch([], 8, nextFilter, progress, startGameId));
      setViewMode('timeline');
    },
    [progress]
  );

  const handleInspectOnMap = useCallback((gameId: GameId) => {
    sound.tap();
    setMapFocusGame(gameId);
    setViewMode('topography');
  }, []);

  const toggleSound = () => {
    setProgress((prev) =>
      updateSettings(prev, { soundEnabled: !prev.settings.soundEnabled })
    );
  };

  const toggleAutoAdvance = () => {
    sound.tap();
    setProgress((prev) =>
      updateSettings(prev, { autoAdvance: !prev.settings.autoAdvance })
    );
  };

  const toggleTheme = () => {
    sound.tap();
    setProgress((prev) =>
      updateSettings(prev, {
        theme: prev.settings.theme === 'dark' ? 'light' : 'dark',
      })
    );
  };

  const todayCount = progress.dailyCounts[getTodayKey()] ?? 0;

  return (
    <div className="app-root">
      <header className="top-nav">
        <button
          type="button"
          className="brand-btn"
          onClick={() => handleStartTimeline({ type: 'all' })}
          title="タイムラインの先頭へ"
        >
          <span className="brand-mark">∞</span>
          <span className="brand-text">無限脳トレ</span>
        </button>

        <nav className="segmented-control" aria-label="表示モード切替">
          <button
            type="button"
            className={`seg-btn ${viewMode === 'timeline' ? 'is-active' : ''}`}
            onClick={() => setViewMode('timeline')}
          >
            <InfinityIcon size={14} />
            <span>タイムライン</span>
          </button>
          <button
            type="button"
            className={`seg-btn ${viewMode === 'topography' ? 'is-active' : ''}`}
            onClick={() => setViewMode('topography')}
          >
            <Compass size={14} />
            <span>トポグラフィ</span>
          </button>
        </nav>

        <div className="nav-right">
          <div
            className="nav-stat mono"
            title={`現在レート ${progress.rating}（最高 ${progress.peakRating}） / 合計 ${progress.totalXp.toLocaleString()}pt / 連続 ${progress.currentStreak} / 今日 ${todayCount}問`}
          >
            <strong className="nav-rate">
              <span className="rate-full">Rate </span>
              <span className="rate-short">R</span>
              {progress.rating}
            </strong>
            <span className="nav-stat-sep">·</span>
            <span className="nav-stat-today">{progress.totalXp.toLocaleString()}pt</span>
            <span className="nav-stat-sep">·</span>
            <span className="nav-stat-today">今日 {todayCount}</span>
          </div>

          <button
            type="button"
            data-savekey-trigger="true"
            className={`quiet-icon-btn ${saveKeyOpen ? 'is-active' : ''}`}
            onClick={() => {
              sound.tap();
              setSaveKeyOpen((v) => !v);
            }}
            title="進捗保存キー"
            aria-label="進捗保存キー"
          >
            <KeyRound size={15} />
          </button>

          <button
            type="button"
            className={`quiet-icon-btn ${progress.settings.autoAdvance ? 'is-active' : ''}`}
            onClick={toggleAutoAdvance}
            title={`自動送り: ${progress.settings.autoAdvance ? 'ON' : 'OFF'}`}
            aria-label="自動送り切替"
          >
            <FastForward size={15} />
          </button>

          <button
            type="button"
            className={`quiet-icon-btn ${progress.settings.soundEnabled ? 'is-active' : ''}`}
            onClick={toggleSound}
            title={`効果音: ${progress.settings.soundEnabled ? 'ON' : 'OFF'}`}
            aria-label="効果音切替"
          >
            {progress.settings.soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
          </button>

          <button
            type="button"
            className="quiet-icon-btn"
            onClick={toggleTheme}
            title="テーマ切替"
            aria-label="テーマ切替"
          >
            {progress.settings.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </header>

      {saveKeyOpen && (
        <SaveKeyPopover
          progress={progress}
          onRestore={(restored) => {
            setProgress(restored);
            setFeedItems(generateFeedBatch([], 8, filter, restored));
          }}
          onClose={() => setSaveKeyOpen(false)}
        />
      )}

      <main className="app-main">
        {viewMode === 'timeline' ? (
          <TimelineFeed
            items={feedItems}
            filter={filter}
            favorites={progress.favorites}
            autoAdvance={progress.settings.autoAdvance}
            onNeedMore={handleNeedMore}
            onCardComplete={handleCardComplete}
            onRetryCard={handleRetryCard}
            onResetGame={handleResetGame}
            onToggleFavorite={handleToggleFavorite}
            onClearFilter={() => handleStartTimeline({ type: 'all' })}
            onInspectOnMap={handleInspectOnMap}
          />
        ) : (
          <TopographyMap
            progress={progress}
            initialFocusGame={mapFocusGame}
            onStartTimeline={handleStartTimeline}
            onToggleFavorite={handleToggleFavorite}
            onResetGame={handleResetGame}
          />
        )}
      </main>
    </div>
  );
}
