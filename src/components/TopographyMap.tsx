import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  ChevronRight,
  Compass,
  List,
  Play,
  RefreshCcw,
  Repeat,
  Search,
} from 'lucide-react';
import {
  DOMAIN_ORDER,
  DOMAINS,
  GAME_MAP,
  GAMES,
  getDomainGames,
} from '../engine/catalog';
import type { DomainId, GameId, OriginEra, StreamFilter, UserProgress } from '../types/game';

interface TopographyMapProps {
  progress: UserProgress;
  initialFocusGame?: GameId | null;
  onStartTimeline: (filter: StreamFilter, startGameId?: GameId) => void;
  onToggleFavorite: (gameId: GameId) => void;
  onResetGame: (gameId: GameId) => void;
}

function CognitiveRadar({ progress }: { progress: UserProgress }) {
  const cx = 92;
  const cy = 96;
  const maxR = 60;
  const count = DOMAIN_ORDER.length;

  const scores = useMemo(() => {
    return DOMAIN_ORDER.map((domainId) => {
      const domainGames = getDomainGames(domainId);
      const avgRating =
        domainGames.reduce(
          (sum, g) => sum + (progress.gameStats[g.id]?.rating ?? progress.rating),
          0
        ) / domainGames.length;
      return Math.max(0.18, Math.min(1, (avgRating - 800) / 1400));
    });
  }, [progress]);

  const pointAt = (i: number, ratio: number) => {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / count;
    return [cx + Math.cos(angle) * maxR * ratio, cy + Math.sin(angle) * maxR * ratio] as const;
  };

  const polyPoints = scores.map((s, i) => pointAt(i, s).join(',')).join(' ');

  return (
    <svg className="radar-svg" viewBox="0 0 184 172" aria-label="3領域の記録バランス">
      {[0.33, 0.66, 1].map((r) => (
        <polygon
          key={r}
          points={DOMAIN_ORDER.map((_, i) => pointAt(i, r).join(',')).join(' ')}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth="1"
        />
      ))}
      {DOMAIN_ORDER.map((d, i) => {
        const [x, y] = pointAt(i, 1);
        const [lx, ly] = pointAt(i, 1.24);
        return (
          <g key={d}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="var(--border-subtle)" strokeWidth="1" />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="12"
              fontWeight="700"
              fill="var(--text-secondary)"
            >
              {DOMAINS[d].shortKanji}
            </text>
          </g>
        );
      })}
      <polygon
        points={polyPoints}
        fill="var(--radar-fill)"
        stroke="var(--text-primary)"
        strokeWidth="1.6"
      />
      {scores.map((s, i) => {
        const [x, y] = pointAt(i, s);
        return <circle key={i} cx={x} cy={y} r="3" fill="var(--text-primary)" />;
      })}
    </svg>
  );
}

export function TopographyMap({
  progress,
  initialFocusGame,
  onStartTimeline,
  onToggleFavorite,
  onResetGame,
}: TopographyMapProps) {
  const defaultSelected =
    initialFocusGame && GAME_MAP[initialFocusGame] ? initialFocusGame : 'cube-rolling';
  const [selectedId, setSelectedId] = useState<GameId>(defaultSelected);
  const [activeDomain, setActiveDomain] = useState<DomainId | 'all'>(() =>
    initialFocusGame && GAME_MAP[initialFocusGame] ? GAME_MAP[initialFocusGame].domain : 'all'
  );
  const [query, setQuery] = useState('');
  const [resetNotice, setResetNotice] = useState<GameId | null>(null);
  const [subView, setSubView] = useState<'map' | 'list'>(() =>
    typeof window !== 'undefined' && window.innerWidth <= 640 ? 'list' : 'map'
  );

  const selectedMeta = GAME_MAP[selectedId] ?? GAMES[0];
  const selectedDomain = DOMAINS[selectedMeta.domain];
  const selectedStats = progress.gameStats[selectedMeta.id];
  const selectedLevel = selectedStats?.level ?? 1;
  const isFav = progress.favorites.includes(selectedMeta.id);

  const visibleGames = useMemo(() => {
    const base = activeDomain === 'all' ? GAMES : getDomainGames(activeDomain);
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.originLabel.toLowerCase().includes(q) ||
        g.instruction.toLowerCase().includes(q) ||
        DOMAINS[g.domain].name.includes(q)
    );
  }, [activeDomain, query]);

  const exploredCount = GAMES.filter((g) => (progress.gameStats[g.id]?.plays ?? 0) > 0).length;

  const domainSummary = useMemo(() => {
    return DOMAIN_ORDER.map((dId) => {
      const list = getDomainGames(dId);
      const played = list.filter((g) => (progress.gameStats[g.id]?.plays ?? 0) > 0).length;
      const avgRating = Math.round(
        list.reduce((s, g) => s + (progress.gameStats[g.id]?.rating ?? progress.rating), 0) /
          list.length
      );
      return { id: dId, list, played, avgRating };
    });
  }, [progress]);

  const activeDomainGames = useMemo(
    () => (activeDomain === 'all' ? [] : getDomainGames(activeDomain)),
    [activeDomain]
  );

  const validFavCount = progress.favorites.filter((id) => Boolean(GAME_MAP[id])).length;

  const handleResetSelected = () => {
    onResetGame(selectedMeta.id);
    setResetNotice(selectedMeta.id);
    window.setTimeout(() => setResetNotice((cur) => (cur === selectedMeta.id ? null : cur)), 2000);
  };

  return (
    <div className="topo-page">
      <div className="topo-toolbar">
        <div className="topo-title-group">
          <h1>全{GAMES.length}種</h1>
          <span className="topo-subtitle mono">
            Rate {progress.rating}（最高 {progress.peakRating}） · {exploredCount}/{GAMES.length} プレイ済み
          </span>
        </div>

        <div className="topo-actions-row">
          <div className="segmented-control" role="tablist" aria-label="表示形式">
            <button
              type="button"
              role="tab"
              aria-selected={subView === 'map'}
              className={`seg-btn ${subView === 'map' ? 'is-active' : ''}`}
              onClick={() => setSubView('map')}
            >
              <Compass size={14} /> マップ
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subView === 'list'}
              className={`seg-btn ${subView === 'list' ? 'is-active' : ''}`}
              onClick={() => setSubView('list')}
            >
              <List size={14} /> リスト
            </button>
          </div>

          <div className="era-links">
            {(['古', '近', '今'] as OriginEra[]).map((era) => (
              <button
                key={era}
                type="button"
                className="btn-ghost"
                onClick={() => onStartTimeline({ type: 'era', era })}
              >
                {era === '古' ? '古典' : era === '近' ? '近代' : '現代'}
              </button>
            ))}
            {validFavCount > 0 && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => onStartTimeline({ type: 'favorites' })}
              >
                保存済み ({validFavCount})
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="topo-layout">
        <div className="topo-surface">
          <div className="topo-domain-bar">
            <button
              type="button"
              className={`domain-tab ${activeDomain === 'all' ? 'is-active' : ''}`}
              onClick={() => setActiveDomain('all')}
            >
              すべて ({GAMES.length})
            </button>
            {DOMAIN_ORDER.map((dId) => {
              const d = DOMAINS[dId];
              const count = getDomainGames(dId).length;
              return (
                <button
                  key={dId}
                  type="button"
                  className={`domain-tab ${activeDomain === dId ? 'is-active' : ''}`}
                  onClick={() => {
                    setActiveDomain(dId);
                    const first = getDomainGames(dId)[0];
                    if (first && selectedMeta.domain !== dId) setSelectedId(first.id);
                  }}
                >
                  {d.name} ({count})
                </button>
              );
            })}
          </div>

          {subView === 'map' ? (
            <div className="topo-map-scroll">
              {activeDomain === 'all' ? (
                <svg
                  className="topo-svg"
                  viewBox="0 0 1000 410"
                  role="img"
                  aria-label="無限生成脳トレ100種の3領域マップ"
                >
                  <line x1="190" y1="205" x2="500" y2="205" stroke="var(--map-edge)" strokeWidth="1.4" opacity="0.45" />
                  <line x1="500" y1="205" x2="810" y2="205" stroke="var(--map-edge)" strokeWidth="1.4" opacity="0.45" />

                  {domainSummary.map((ds, dIdx) => {
                    const ox = 32 + dIdx * 320;
                    const oy = 24;
                    const info = DOMAINS[ds.id];
                    const hasSelected = selectedMeta.domain === ds.id;

                    return (
                      <g
                        key={ds.id}
                        transform={`translate(${ox}, ${oy})`}
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                          setActiveDomain(ds.id);
                          if (selectedMeta.domain !== ds.id && ds.list[0]) {
                            setSelectedId(ds.list[0].id);
                          }
                        }}
                      >
                        <rect
                          width={296}
                          height={362}
                          rx={18}
                          fill="var(--surface-elevated)"
                          stroke={hasSelected ? 'var(--text-primary)' : 'var(--border-subtle)'}
                          strokeWidth={hasSelected ? 1.6 : 1}
                        />
                        <text x={20} y={36} fontSize="16" fontWeight="800" fill="var(--text-primary)">
                          {info.name}
                        </text>
                        <text x={276} y={36} textAnchor="end" fontSize="12" fontWeight="700" fill="var(--text-muted)">
                          {ds.list.length}種 · R{ds.avgRating}
                        </text>
                        <text x={20} y={56} fontSize="11.5" fill="var(--text-secondary)">
                          プレイ済み {ds.played}/{ds.list.length} · クリックで展開
                        </text>

                        {ds.list.map((g, i) => {
                          const gx = 32 + (i % 6) * 46;
                          const gy = 92 + Math.floor(i / 6) * 46;
                          const played = (progress.gameStats[g.id]?.plays ?? 0) > 0;
                          const isSel = g.id === selectedMeta.id;
                          return (
                            <g
                              key={g.id}
                              transform={`translate(${gx}, ${gy})`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedId(g.id);
                              }}
                            >
                              <title>{g.title}</title>
                              <circle
                                r={isSel ? 14.5 : 12.5}
                                fill={
                                  isSel
                                    ? 'var(--text-primary)'
                                    : played
                                      ? 'var(--surface-hover)'
                                      : 'var(--surface-card)'
                                }
                                stroke={
                                  isSel
                                    ? 'var(--text-primary)'
                                    : played
                                      ? 'var(--text-secondary)'
                                      : 'var(--border-subtle)'
                                }
                                strokeWidth={isSel ? 1.8 : 1.1}
                              />
                              <text
                                y={3.5}
                                textAnchor="middle"
                                fontSize="9"
                                fontWeight="700"
                                fill={isSel ? 'var(--bg-app)' : 'var(--text-secondary)'}
                              >
                                {g.title.slice(0, 2)}
                              </text>
                            </g>
                          );
                        })}
                      </g>
                    );
                  })}
                </svg>
              ) : (
                <div className="topo-drill-wrap">
                  <div className="topo-drill-bar">
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => setActiveDomain('all')}
                    >
                      <ArrowLeft size={14} /> 3領域全体へ
                    </button>
                    <span className="topo-drill-title">
                      {DOMAINS[activeDomain].name}（全{activeDomainGames.length}種）
                    </span>
                  </div>
                  <svg
                    className="topo-svg is-drill"
                    viewBox={`0 0 960 ${Math.ceil(activeDomainGames.length / 3) * 74 + 28}`}
                    role="img"
                    aria-label={`${DOMAINS[activeDomain].name}マップ`}
                  >
                    {activeDomainGames.map((g, idx) => {
                      const next = activeDomainGames[idx + 1];
                      if (!next || next.engine !== g.engine) return null;
                      const x1 = 166 + (idx % 3) * 314;
                      const y1 = 44 + Math.floor(idx / 3) * 74;
                      const x2 = 166 + ((idx + 1) % 3) * 314;
                      const y2 = 44 + Math.floor((idx + 1) / 3) * 74;
                      return (
                        <line
                          key={`${g.id}-${next.id}`}
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="var(--map-edge)"
                          strokeWidth="1.6"
                          opacity="0.65"
                        />
                      );
                    })}

                    {activeDomainGames.map((g, idx) => {
                      const cx = 166 + (idx % 3) * 314;
                      const cy = 44 + Math.floor(idx / 3) * 74;
                      const stats = progress.gameStats[g.id];
                      const plays = stats?.plays ?? 0;
                      const gLv = stats?.level ?? 1;
                      const gRating = stats?.rating ?? progress.rating;
                      const isSel = g.id === selectedMeta.id;
                      const shortTitle = g.title.length > 13 ? `${g.title.slice(0, 12)}…` : g.title;

                      return (
                        <g
                          key={g.id}
                          transform={`translate(${cx}, ${cy})`}
                          style={{ cursor: 'pointer' }}
                          onClick={() => setSelectedId(g.id)}
                        >
                          <rect
                            x={-136}
                            y={-24}
                            width={272}
                            height={48}
                            rx={12}
                            fill={isSel ? 'var(--text-primary)' : 'var(--surface-card)'}
                            stroke={
                              isSel
                                ? 'var(--text-primary)'
                                : plays > 0
                                  ? 'var(--border-strong)'
                                  : 'var(--border-subtle)'
                            }
                            strokeWidth={isSel ? 1.8 : 1}
                          />
                          <text
                            y={-2}
                            textAnchor="middle"
                            fontSize="13"
                            fontWeight="700"
                            fill={isSel ? 'var(--bg-app)' : 'var(--text-primary)'}
                          >
                            {shortTitle}
                          </text>
                          <text
                            y={14}
                            textAnchor="middle"
                            fontSize="10.5"
                            fontWeight="600"
                            fill={isSel ? 'var(--bg-app)' : 'var(--text-muted)'}
                            opacity={isSel ? 0.8 : 1}
                          >
                            {plays > 0 ? `Lv.${gLv} · R${gRating}` : `Lv.1 · ${g.originLabel}`}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              )}
            </div>
          ) : (
            <div className="topo-list-wrap">
              <div className="topo-search-box">
                <Search size={14} className="topo-search-icon" />
                <input
                  type="search"
                  className="topo-search-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`${GAMES.length}種から検索（例：サイコロ、数独、ハノイ、魔方陣）`}
                  aria-label="脳トレ種目を検索"
                />
              </div>

              <div className="game-row-list" role="list">
                {visibleGames.map((g) => {
                  const stats = progress.gameStats[g.id];
                  const isSelected = g.id === selectedMeta.id;
                  const saved = progress.favorites.includes(g.id);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      role="listitem"
                      className={`game-row ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => setSelectedId(g.id)}
                    >
                      <div className="game-row-main">
                        <span className="game-row-title">{g.title}</span>
                        <span className="game-row-meta">
                          {DOMAINS[g.domain].name} · {g.originLabel}
                        </span>
                      </div>
                      <div className="game-row-right">
                        {saved && <span className="row-exception-note">保存</span>}
                        <span className="mono game-row-lv">
                          {stats && stats.plays > 0
                            ? `Lv.${stats.level} · R${stats.rating}`
                            : 'Lv.1'}
                        </span>
                        <ChevronRight size={15} className="row-chevron" />
                      </div>
                    </button>
                  );
                })}
                {visibleGames.length === 0 && (
                  <div className="topo-empty">一致する種目が見つかりませんでした</div>
                )}
              </div>
            </div>
          )}
        </div>

        <aside className="topo-sidebar">
          <div className="inspector-panel">
            <div className="inspector-header">
              <div>
                <div className="card-meta-line">
                  <span>{selectedDomain.name}</span>
                  <span>·</span>
                  <span>{selectedMeta.originLabel}</span>
                </div>
                <h2 className="inspector-title">{selectedMeta.title}</h2>
              </div>
              <button
                type="button"
                className={`quiet-icon-btn ${isFav ? 'is-fav' : ''}`}
                onClick={() => onToggleFavorite(selectedMeta.id)}
                title={isFav ? '保存を解除' : '保存する'}
                aria-label={isFav ? '保存を解除' : '保存する'}
              >
                <Bookmark size={16} fill={isFav ? 'currentColor' : 'none'} />
              </button>
            </div>

            <p className="inspector-trivia">{selectedMeta.trivia}</p>

            <div className="inspector-stat-line mono">
              <span>Lv.{selectedLevel}</span>
              <span>·</span>
              <span>Rate {selectedStats?.rating ?? progress.rating}</span>
              <span>·</span>
              <span>{selectedStats?.plays ?? 0}回</span>
              <span>·</span>
              <span>
                {selectedStats && selectedStats.plays > 0
                  ? `${Math.round((selectedStats.wins / selectedStats.plays) * 100)}%`
                  : '—'}
              </span>
            </div>

            <div className="inspector-actions">
              <button
                type="button"
                className="btn-primary btn-block"
                onClick={() => onStartTimeline({ type: 'all' }, selectedMeta.id)}
              >
                <Play size={15} /> ここから開始
              </button>
              <div className="inspector-secondary-row">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onStartTimeline({ type: 'game', gameId: selectedMeta.id })}
                >
                  <Repeat size={14} /> この種目だけ
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={!selectedStats}
                  onClick={handleResetSelected}
                  title="この種目のレベルと記録をLv.1にリセット"
                >
                  <RefreshCcw size={14} />
                  {resetNotice === selectedMeta.id ? 'リセット済' : 'Lvリセット'}
                </button>
              </div>
            </div>
          </div>

          <div className="radar-panel">
            <div className="radar-header">
              <h3>記録バランス</h3>
              <span className="mono">
                正解 {progress.totalWins} · 最高連続 {progress.bestStreak}
              </span>
            </div>
            <CognitiveRadar progress={progress} />
          </div>
        </aside>
      </div>

      <footer className="oss-footer mono">
        <span>MUGEN NOUTORE · GNU GPL-3.0</span>
        <span aria-hidden="true">·</span>
        <a
          href="https://github.com/Hana1015/mugen-noutore"
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub
        </a>
        <span aria-hidden="true">·</span>
        <a
          href="https://github.com/Hana1015/mugen-noutore/blob/main/LICENSE"
          target="_blank"
          rel="noopener noreferrer"
        >
          LICENSE
        </a>
      </footer>
    </div>
  );
}
