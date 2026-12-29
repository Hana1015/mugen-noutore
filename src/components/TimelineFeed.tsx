import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { DOMAINS, GAME_MAP } from '../engine/catalog';
import { GameCard } from './GameCard';
import type { FeedItem, GameId, GameResult, StreamFilter } from '../types/game';

interface TimelineFeedProps {
  items: FeedItem[];
  filter: StreamFilter;
  favorites: GameId[];
  autoAdvance: boolean;
  onNeedMore: () => void;
  onCardComplete: (
    uid: string,
    gameId: GameId,
    problemRating: number,
    result: GameResult
  ) => void;
  onRetryCard: (uid: string) => void;
  onResetGame: (gameId: GameId) => void;
  onToggleFavorite: (gameId: GameId) => void;
  onClearFilter: () => void;
  onInspectOnMap: (gameId: GameId) => void;
}

function getFilterLabel(filter: StreamFilter): string | null {
  if (filter.type === 'all') return null;
  if (filter.type === 'domain') return DOMAINS[filter.domain].name;
  if (filter.type === 'game') return GAME_MAP[filter.gameId].title;
  if (filter.type === 'favorites') return '保存済み';
  if (filter.type === 'era') return `${filter.era}の脳トレ`;
  return null;
}

export function TimelineFeed({
  items,
  filter,
  favorites,
  autoAdvance,
  onNeedMore,
  onCardComplete,
  onRetryCard,
  onResetGame,
  onToggleFavorite,
  onClearFilter,
  onInspectOnMap,
}: TimelineFeedProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const autoTimerRef = useRef<number | null>(null);

  const clearAutoTimer = useCallback(() => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  }, []);

  const scrollToIndex = useCallback(
    (targetIdx: number) => {
      clearAutoTimer();
      const container = scrollerRef.current;
      if (!container) return;
      const clamped = Math.max(0, Math.min(items.length - 1, targetIdx));
      const slide = container.querySelector<HTMLElement>(`[data-index="${clamped}"]`);
      if (slide) {
        slide.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [items.length, clearAutoTimer]
  );

  const firstUid = items[0]?.uid;
  useEffect(() => {
    clearAutoTimer();
    setActiveIndex(0);
    if (scrollerRef.current) {
      scrollerRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [firstUid, clearAutoTimer]);

  useEffect(() => {
    const container = scrollerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
            const idxAttr = entry.target.getAttribute('data-index');
            if (idxAttr !== null) {
              const idx = Number(idxAttr);
              if (!Number.isNaN(idx)) {
                setActiveIndex(idx);
              }
            }
          }
        }
      },
      { root: container, threshold: [0.55, 0.75] }
    );

    const slides = container.querySelectorAll('.feed-slide');
    slides.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, [items.length]);

  useEffect(() => {
    if (activeIndex >= items.length - 4) {
      onNeedMore();
    }
  }, [activeIndex, items.length, onNeedMore]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === 'j') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'k') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, scrollToIndex]);

  useEffect(() => () => clearAutoTimer(), [clearAutoTimer]);

  const handleComplete = (
    uid: string,
    gameId: GameId,
    problemRating: number,
    idx: number,
    result: GameResult
  ) => {
    onCardComplete(uid, gameId, problemRating, result);
    if (autoAdvance) {
      clearAutoTimer();
      autoTimerRef.current = window.setTimeout(() => {
        scrollToIndex(idx + 1);
      }, 1150);
    }
  };

  const filterLabel = getFilterLabel(filter);

  return (
    <div className="timeline-wrapper">
      {/* Badge strictly for exception: active filter override (Unslop #6) */}
      {filterLabel && (
        <div className="active-filter-chip">
          <span>絞込：{filterLabel}</span>
          <button type="button" onClick={onClearFilter} title="絞込を解除" aria-label="絞込を解除">
            <X size={13} />
          </button>
        </div>
      )}

      <div className="timeline-scroller" ref={scrollerRef}>
        {items.map((item, idx) => (
          <GameCard
            key={item.uid}
            item={item}
            index={idx}
            isActive={idx === activeIndex}
            isFavorite={favorites.includes(item.gameId)}
            autoAdvance={autoAdvance}
            onComplete={(uid, res) =>
              handleComplete(uid, item.gameId, item.problemRating, idx, res)
            }
            onRetryCard={() => onRetryCard(item.uid)}
            onResetGame={() => onResetGame(item.gameId)}
            onNext={() => scrollToIndex(idx + 1)}
            onToggleFavorite={onToggleFavorite}
            onInspectOnMap={onInspectOnMap}
          />
        ))}
      </div>
    </div>
  );
}
