import { useEffect, useState } from 'react';
import {
  ArrowDown,
  Bookmark,
  Compass,
  Info,
  RefreshCcw,
  RotateCcw,
  X,
} from 'lucide-react';
import { DOMAINS, GAME_MAP } from '../engine/catalog';
import { GAME_ENGINES } from '../games/registry';
import type { FeedItem, GameId, GameResult } from '../types/game';

interface GameCardProps {
  item: FeedItem;
  index: number;
  isActive: boolean;
  isFavorite: boolean;
  autoAdvance: boolean;
  onComplete: (uid: string, result: GameResult) => void;
  onRetryCard: () => void;
  onResetGame: () => void;
  onNext: () => void;
  onToggleFavorite: (gameId: GameId) => void;
  onInspectOnMap: (gameId: GameId) => void;
}

export function GameCard({
  item,
  index,
  isActive,
  isFavorite,
  autoAdvance,
  onComplete,
  onRetryCard,
  onResetGame,
  onNext,
  onToggleFavorite,
  onInspectOnMap,
}: GameCardProps) {
  const meta = GAME_MAP[item.gameId];
  const domain = DOMAINS[meta.domain];
  const GameComp = GAME_ENGINES[meta.engine];

  const [showInfo, setShowInfo] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  const displayResult = item.completed;

  useEffect(() => {
    setElapsedMs(0);
  }, [item.seed, item.level]);

  useEffect(() => {
    if (!isActive || showInfo || displayResult) return;
    const startedAt = Date.now() - elapsedMs;
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive, showInfo, Boolean(displayResult), item.seed, item.level]);

  const handleComplete = (res: GameResult) => {
    onComplete(item.uid, res);
  };

  const handleRetrySame = () => {
    setShowInfo(false);
    onRetryCard();
  };

  const handleReset = () => {
    setShowInfo(false);
    onResetGame();
  };

  return (
    <section
      className={`feed-slide ${isActive ? 'is-active' : ''}`}
      data-index={index}
      aria-label={`${meta.title}（${domain.name}）`}
    >
      <div className="feed-card-shell">
        <article className="game-card">
          <header className="card-header">
            <div className="card-header-left">
              <div className="card-meta-line">
                <span>{domain.name}</span>
                <span aria-hidden="true">·</span>
                <span>{meta.originLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="mono">
                  Lv.{item.level} · R{item.problemRating}
                </span>
              </div>
              <h2 className="card-title">{meta.title}</h2>
              <p className="card-instruction">{meta.instruction}</p>
            </div>

            <div className="card-header-actions">
              {item.level > 1 && (
                <button
                  type="button"
                  className="quiet-icon-btn"
                  onClick={handleReset}
                  title="この種目をLv.1にリセット"
                  aria-label="この種目をLv.1にリセット"
                >
                  <RefreshCcw size={15} />
                </button>
              )}
              <button
                type="button"
                className={`quiet-icon-btn ${isFavorite ? 'is-fav' : ''}`}
                onClick={() => onToggleFavorite(item.gameId)}
                title={isFavorite ? '保存を解除' : '保存する'}
                aria-label={isFavorite ? '保存を解除' : '保存する'}
              >
                <Bookmark size={16} fill={isFavorite ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                className={`quiet-icon-btn ${showInfo ? 'is-active' : ''}`}
                onClick={() => setShowInfo((v) => !v)}
                title="由来・リセット"
                aria-label="由来・リセット"
              >
                {showInfo ? <X size={16} /> : <Info size={16} />}
              </button>
            </div>
          </header>

          <div className="card-body">
            <div className={`card-stage-layer ${showInfo ? 'is-hidden' : ''}`}>
              <GameComp
                key={`${item.uid}-${item.seed}-${item.level}`}
                seed={item.seed}
                level={item.level}
                variant={meta.variant}
                isActive={isActive && !showInfo}
                onComplete={handleComplete}
              />
            </div>

            {showInfo && (
              <div className="card-info-overlay">
                <div className="info-meta">{meta.originLabel}</div>
                <p className="info-text">{meta.trivia}</p>
                <div className="info-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={handleReset}
                    title="この種目のレベルをLv.1に戻す"
                  >
                    <RefreshCcw size={14} /> Lv.1にリセット
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => onInspectOnMap(item.gameId)}
                  >
                    <Compass size={15} /> マップで見る
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => setShowInfo(false)}
                  >
                    戻る
                  </button>
                </div>
              </div>
            )}
          </div>

          <footer
            className={`card-footer ${
              displayResult ? (displayResult.correct ? 'is-win' : 'is-miss') : ''
            }`}
          >
            <div className="footer-status">
              {displayResult ? (
                <>
                  <div className="footer-result-row">
                    <span className={`result-tag ${displayResult.correct ? 'is-win' : 'is-miss'}`}>
                      {displayResult.correct ? `正解 · Lv.${item.level + 1}へ` : '不正解'}
                    </span>
                    <span className="mono footer-xp">
                      +{Math.round(displayResult.score)}pt（{(displayResult.timeMs / 1000).toFixed(1)}秒
                      {displayResult.correct && displayResult.speedMult
                        ? ` · ×${displayResult.speedMult.toFixed(2)}`
                        : ''}
                      ）
                    </span>
                    {typeof displayResult.newRating === 'number' &&
                      typeof displayResult.ratingDelta === 'number' && (
                        <span className="mono footer-xp">
                          R{displayResult.newRating} (
                          {displayResult.ratingDelta >= 0
                            ? `+${displayResult.ratingDelta}`
                            : displayResult.ratingDelta}
                          )
                        </span>
                      )}
                  </div>
                  {displayResult.detail && (
                    <div className="footer-detail">{displayResult.detail}</div>
                  )}
                </>
              ) : (
                <span className="footer-idle mono">
                  #{index + 1} · {(elapsedMs / 1000).toFixed(1)}s
                </span>
              )}
            </div>

            <div className="footer-controls">
              <button
                type="button"
                className="btn-ghost"
                onClick={handleRetrySame}
                title={displayResult ? '次のレベルでもう1問' : '同じ種目で別の問題'}
              >
                <RotateCcw size={14} />
                <span>{displayResult ? 'もう1問' : '別問'}</span>
              </button>
              <button
                type="button"
                className={displayResult ? 'btn-primary' : 'btn-secondary'}
                onClick={onNext}
                title="次へ (↓)"
              >
                <span>次へ</span>
                <ArrowDown size={14} />
              </button>
            </div>

            {displayResult && autoAdvance && (
              <div className="auto-advance-bar">
                <div className="auto-advance-fill" />
              </div>
            )}
          </footer>
        </article>
      </div>
    </section>
  );
}
