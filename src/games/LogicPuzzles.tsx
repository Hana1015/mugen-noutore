import { useEffect, useMemo, useRef, useState } from 'react';
import { createRng, pickOne, randInt, shuffle } from '../engine/random';
import { sound } from '../engine/sound';
import type { GameProps } from '../types/game';

export function ShortestPath({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    type NodeSpec = { label: string; x: number; y: number };
    let nodes: NodeSpec[];
    let pairs: [number, number][];

    if (level <= 2) {
      nodes = [
        { label: 'S', x: 22, y: 76 },
        { label: 'A', x: 88, y: 26 },
        { label: 'B', x: 88, y: 126 },
        { label: 'C', x: 146, y: 76 },
        { label: 'G', x: 202, y: 76 },
      ];
      pairs = [
        [0, 1], [0, 2], [1, 2], [1, 3], [2, 3], [1, 4], [2, 4], [3, 4],
      ];
    } else if (level <= 5) {
      nodes = [
        { label: 'S', x: 20, y: 76 },
        { label: 'A', x: 78, y: 26 },
        { label: 'B', x: 78, y: 126 },
        { label: 'C', x: 142, y: 26 },
        { label: 'D', x: 142, y: 126 },
        { label: 'G', x: 202, y: 76 },
      ];
      const diag: [number, number] = rng() < 0.5 ? [1, 4] : [2, 3];
      pairs = [
        [0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [3, 4], diag, [3, 5], [4, 5],
      ];
    } else {
      nodes = [
        { label: 'S', x: 18, y: 76 },
        { label: 'A', x: 74, y: 24 },
        { label: 'B', x: 74, y: 76 },
        { label: 'C', x: 74, y: 128 },
        { label: 'D', x: 140, y: 34 },
        { label: 'E', x: 140, y: 118 },
        { label: 'G', x: 202, y: 76 },
      ];
      pairs = [
        [0, 1], [0, 2], [0, 3], [1, 2], [2, 3],
        [1, 4], [2, 4], [2, 5], [3, 5], [4, 5],
        [4, 6], [5, 6],
      ];
    }

    const maxW = Math.min(18, 6 + level);
    const edges = pairs.map(([u, v]) => ({ u, v, w: randInt(rng, 1, maxW) }));

    // Dijkstra from 0 to nodes.length - 1
    const n = nodes.length;
    const dist = Array<number>(n).fill(Infinity);
    const prev = Array<number>(n).fill(-1);
    const used = Array<boolean>(n).fill(false);
    dist[0] = 0;

    for (let iter = 0; iter < n; iter++) {
      let best = -1;
      for (let i = 0; i < n; i++) {
        if (!used[i] && (best === -1 || dist[i] < dist[best])) best = i;
      }
      if (best === -1 || dist[best] === Infinity) break;
      used[best] = true;
      for (const e of edges) {
        if (e.u === best && dist[best] + e.w < dist[e.v]) {
          dist[e.v] = dist[best] + e.w;
          prev[e.v] = best;
        } else if (e.v === best && dist[best] + e.w < dist[e.u]) {
          dist[e.u] = dist[best] + e.w;
          prev[e.u] = best;
        }
      }
    }

    const ans = dist[n - 1];
    const pathNodes: number[] = [];
    for (let cur = n - 1; cur !== -1; cur = prev[cur]) pathNodes.push(cur);
    pathNodes.reverse();
    const pathEdgeKeys = new Set<string>();
    for (let i = 0; i + 1 < pathNodes.length; i++) {
      const a = pathNodes[i];
      const b = pathNodes[i + 1];
      pathEdgeKeys.add(a < b ? `${a}-${b}` : `${b}-${a}`);
    }

    const set = new Set<number>([ans]);
    const deltas = [-4, -3, -2, -1, 1, 2, 3, 4, 5, 6];
    while (set.size < 4) {
      const c = ans + pickOne(rng, deltas);
      if (c > 0 && c !== ans) set.add(c);
    }

    return {
      nodes,
      edges,
      ans,
      pathLabel: pathNodes.map((i) => nodes[i].label).join(' → '),
      pathEdgeKeys,
      choices: shuffle(rng, Array.from(set)),
    };
  }, [seed, level]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const handlePick = (v: number) => {
    if (done) return;
    setPicked(v);
    setDone(true);
    const ok = v === puzzle.ans;
    if (ok) sound.correct(); else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 105 + level * 12 : 0,
      timeMs: Math.max(400, Date.now() - startRef.current),
      detail: `最短：${puzzle.pathLabel}（合計 ${puzzle.ans}）`,
    });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">S から G への最小合計コストは？</div>
      <svg className="euler-svg" viewBox="0 0 220 152" aria-label="最短経路グラフ">
        {puzzle.edges.map((e, i) => {
          const a = puzzle.nodes[e.u];
          const b = puzzle.nodes[e.v];
          const key = e.u < e.v ? `${e.u}-${e.v}` : `${e.v}-${e.u}`;
          const isPath = done && puzzle.pathEdgeKeys.has(key);
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          return (
            <g key={i}>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={isPath ? 'var(--win)' : 'var(--border-strong)'}
                strokeWidth={isPath ? 3.2 : 1.9}
              />
              <rect
                x={mx - 9}
                y={my - 8}
                width="18"
                height="16"
                rx="4"
                fill="var(--surface-card)"
                stroke={isPath ? 'var(--win)' : 'var(--border-subtle)'}
                strokeWidth="1"
              />
              <text
                x={mx}
                y={my + 4}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill={isPath ? 'var(--win)' : 'var(--text-primary)'}
                className="mono"
              >
                {e.w}
              </text>
            </g>
          );
        })}
        {puzzle.nodes.map((nd, i) => {
          const isEnd = i === 0 || i === puzzle.nodes.length - 1;
          return (
            <g key={i}>
              <circle
                cx={nd.x}
                cy={nd.y}
                r={isEnd ? 11.5 : 9.5}
                fill={isEnd ? 'var(--text-primary)' : 'var(--bg-app)'}
                stroke="var(--text-primary)"
                strokeWidth="2"
              />
              <text
                x={nd.x}
                y={nd.y + 3.5}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="800"
                fill={isEnd ? 'var(--bg-app)' : 'var(--text-primary)'}
                className="mono"
              >
                {nd.label}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="choice-grid cols-2">
        {puzzle.choices.map((c) => {
          let cls = 'choice-btn mono';
          if (done) {
            if (c === puzzle.ans) cls += ' is-correct';
            else if (picked === c) cls += ' is-wrong';
          }
          return (
            <button key={c} type="button" className={cls} disabled={done} onClick={() => handlePick(c)}>
              {c}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SkyscraperView({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const n = Math.min(9, 4 + Math.floor((level - 1) / 2));
    const heights = shuffle(rng, Array.from({ length: n }, (_, i) => i + 1));

    const visibleIndices = (fromRight: boolean): Set<number> => {
      const vis = new Set<number>();
      let maxH = 0;
      if (!fromRight) {
        for (let i = 0; i < n; i++) {
          if (heights[i] > maxH) { maxH = heights[i]; vis.add(i); }
        }
      } else {
        for (let i = n - 1; i >= 0; i--) {
          if (heights[i] > maxH) { maxH = heights[i]; vis.add(i); }
        }
      }
      return vis;
    };

    const mode: 'left' | 'right' | 'both' =
      level >= 3 && rng() < 0.35 ? 'both' : rng() < 0.5 ? 'left' : 'right';

    const leftVis = visibleIndices(false);
    const rightVis = visibleIndices(true);
    const ans =
      mode === 'left'
        ? leftVis.size
        : mode === 'right'
          ? rightVis.size
          : leftVis.size + rightVis.size;

    const highlight =
      mode === 'left'
        ? leftVis
        : mode === 'right'
          ? rightVis
          : new Set<number>([...leftVis, ...rightVis]);

    const minAns = mode === 'both' ? 2 : 1;
    const maxAns = mode === 'both' ? n * 2 : n;
    const set = new Set<number>([ans]);
    const deltas = [-2, -1, 1, 2, -3, 3];
    let guard = 0;
    while (set.size < 4 && guard < 40) {
      guard++;
      const c = ans + pickOne(rng, deltas);
      if (c >= minAns && c <= maxAns) set.add(c);
    }
    for (let c = minAns; set.size < 4 && c <= maxAns; c++) set.add(c);

    return {
      n,
      heights,
      mode,
      ans,
      leftCount: leftVis.size,
      rightCount: rightVis.size,
      highlight,
      choices: shuffle(rng, Array.from(set)),
    };
  }, [seed, level]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const handlePick = (v: number) => {
    if (done) return;
    setPicked(v);
    setDone(true);
    const ok = v === puzzle.ans;
    if (ok) sound.correct(); else sound.wrong();
    const detail =
      puzzle.mode === 'both'
        ? `左 ${puzzle.leftCount}棟 + 右 ${puzzle.rightCount}棟 = 合計 ${puzzle.ans}棟`
        : `${puzzle.mode === 'left' ? '左' : '右'}から見えるビルは ${puzzle.ans}棟`;
    onComplete({
      correct: ok,
      score: ok ? 100 + level * 10 : 0,
      timeMs: Math.max(350, Date.now() - startRef.current),
      detail,
    });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">
        {puzzle.mode === 'left'
          ? '→ 左から見て隠れずに見えるビルは何棟？'
          : puzzle.mode === 'right'
            ? '← 右から見て隠れずに見えるビルは何棟？'
            : '→ 左から見える数 ＋ 右から見える数 ←'}
      </div>

      <div className="skyline-stage">
        {puzzle.mode !== 'right' && <div className="skyline-eye mono" aria-hidden="true">→</div>}
        <div className="skyline-bars">
          {puzzle.heights.map((h, i) => {
            const pct = Math.round((h / puzzle.n) * 100);
            const isVis = done && puzzle.highlight.has(i);
            return (
              <div key={i} className="skyline-bar-col">
                <span className="skyline-num mono">{h}</span>
                <div
                  className={`skyline-bar ${isVis ? 'is-visible' : ''}`}
                  style={{ height: `${Math.max(20, pct)}%` }}
                />
              </div>
            );
          })}
        </div>
        {puzzle.mode !== 'left' && <div className="skyline-eye mono" aria-hidden="true">←</div>}
      </div>

      <div className="choice-grid cols-2">
        {puzzle.choices.map((c) => {
          let cls = 'choice-btn mono';
          if (done) {
            if (c === puzzle.ans) cls += ' is-correct';
            else if (picked === c) cls += ' is-wrong';
          }
          return (
            <button key={c} type="button" className={cls} disabled={done} onClick={() => handlePick(c)}>
              {c}棟
            </button>
          );
        })}
      </div>
    </div>
  );
}

function countKakuroSolutions(
  n: number,
  board: number[],
  rowSums: number[],
  colSums: number[],
  limit = 2
): number {
  const work = [...board];
  let sols = 0;
  let nodes = 0;

  const dfs = (idx: number): void => {
    if (sols >= limit || nodes > 1500) return;
    nodes++;
    if (idx === n * n) {
      for (let r = 0; r < n; r++) {
        let s = 0;
        for (let c = 0; c < n; c++) s += work[r * n + c];
        if (s !== rowSums[r]) return;
      }
      for (let c = 0; c < n; c++) {
        let s = 0;
        for (let r = 0; r < n; r++) s += work[r * n + c];
        if (s !== colSums[c]) return;
      }
      sols++;
      return;
    }
    if (work[idx] !== 0) {
      dfs(idx + 1);
      return;
    }
    const r = Math.floor(idx / n);
    const c = idx % n;
    let rSum = 0;
    let rRem = 0;
    let cSum = 0;
    let cRem = 0;
    const usedRow = new Set<number>();
    const usedCol = new Set<number>();
    for (let j = 0; j < n; j++) {
      const rv = work[r * n + j];
      if (rv > 0) { rSum += rv; usedRow.add(rv); } else rRem++;
      const cv = work[j * n + c];
      if (cv > 0) { cSum += cv; usedCol.add(cv); } else cRem++;
    }
    for (let d = 1; d <= 9; d++) {
      if (usedRow.has(d) || usedCol.has(d)) continue;
      const nr = rSum + d;
      const nc = cSum + d;
      if (nr > rowSums[r] || nc > colSums[c]) continue;
      if (rRem === 1 && nr !== rowSums[r]) continue;
      if (cRem === 1 && nc !== colSums[c]) continue;
      if (rRem > 1 && nr + (rRem - 1) * 9 < rowSums[r]) continue;
      if (cRem > 1 && nc + (cRem - 1) * 9 < colSums[c]) continue;
      work[idx] = d;
      dfs(idx + 1);
      work[idx] = 0;
      if (sols >= limit || nodes > 1500) return;
    }
  };

  dfs(0);
  return nodes > 1500 ? limit : sols;
}

export function MiniKakuro({ seed, level, isActive, onComplete }: GameProps) {
  const n = level <= 3 ? 2 : 3;

  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const sol = Array<number>(n * n).fill(0);
    const fill = (idx: number): boolean => {
      if (idx === n * n) return true;
      const r = Math.floor(idx / n);
      const c = idx % n;
      const digits = shuffle(rng, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
      for (const d of digits) {
        let ok = true;
        for (let j = 0; j < n; j++) {
          if (sol[r * n + j] === d || sol[j * n + c] === d) { ok = false; break; }
        }
        if (!ok) continue;
        sol[idx] = d;
        if (fill(idx + 1)) return true;
        sol[idx] = 0;
      }
      return false;
    };
    fill(0);

    const rowSums = Array.from({ length: n }, (_, r) => {
      let s = 0;
      for (let c = 0; c < n; c++) s += sol[r * n + c];
      return s;
    });
    const colSums = Array.from({ length: n }, (_, c) => {
      let s = 0;
      for (let r = 0; r < n; r++) s += sol[r * n + c];
      return s;
    });

    const board = [...sol];
    const targetBlanks = n === 2 ? 3 : level <= 6 ? 5 : 6;
    const order = shuffle(rng, Array.from({ length: n * n }, (_, i) => i));
    let removed = 0;
    for (const idx of order) {
      if (removed >= targetBlanks) break;
      const backup = board[idx];
      board[idx] = 0;
      if (countKakuroSolutions(n, board, rowSums, colSums, 2) === 1) {
        removed++;
      } else {
        board[idx] = backup;
      }
    }

    const fixed = board.map((v) => v !== 0);
    return { sol, board, fixed, rowSums, colSums };
  }, [seed, n, level]);

  const [values, setValues] = useState<number[]>(() => [...puzzle.board]);
  const [selected, setSelected] = useState<number>(() => puzzle.fixed.findIndex((f) => !f));
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const checkSolved = (vals: number[]): boolean => {
    if (vals.some((v) => v < 1 || v > 9)) return false;
    for (let r = 0; r < n; r++) {
      const seen = new Set<number>();
      let s = 0;
      for (let c = 0; c < n; c++) {
        const v = vals[r * n + c];
        if (seen.has(v)) return false;
        seen.add(v);
        s += v;
      }
      if (s !== puzzle.rowSums[r]) return false;
    }
    for (let c = 0; c < n; c++) {
      const seen = new Set<number>();
      let s = 0;
      for (let r = 0; r < n; r++) {
        const v = vals[r * n + c];
        if (seen.has(v)) return false;
        seen.add(v);
        s += v;
      }
      if (s !== puzzle.colSums[c]) return false;
    }
    return true;
  };

  const applyDigit = (d: number) => {
    if (done || selected < 0 || puzzle.fixed[selected]) return;
    sound.tap();
    const next = [...values];
    next[selected] = d;
    setValues(next);

    if (checkSolved(next)) {
      setDone(true);
      sound.correct();
      onComplete({
        correct: true,
        score: 110 + level * 14,
        timeMs: Math.max(400, Date.now() - startRef.current),
        detail: `${n}×${n} サムクロス完成`,
      });
      return;
    }

    if (d !== 0) {
      for (let step = 1; step <= n * n; step++) {
        const cand = (selected + step) % (n * n);
        if (!puzzle.fixed[cand] && next[cand] === 0) {
          setSelected(cand);
          break;
        }
      }
    }
  };

  const allFilled = values.every((v) => v > 0);

  return (
    <div className="game-stage">
      <div className={`pill-banner ${allFilled && !done ? 'is-danger' : ''}`}>
        {done
          ? 'サムクロス完成！'
          : allFilled
            ? '合計または重複（同じ行・列に同数字不可）を見直す'
            : `${n}×${n} 行・列に重複なく 1〜9 を入れて合計を揃える`}
      </div>

      <div className="kakuro-wrap" style={{ gridTemplateColumns: `46px repeat(${n}, 1fr)` }}>
        <div className="kakuro-corner mono">和</div>
        {puzzle.colSums.map((s, c) => (
          <div key={c} className="kakuro-sum mono">↓{s}</div>
        ))}
        {Array.from({ length: n }, (_, r) => (
          <div key={r} style={{ display: 'contents' }}>
            <div className="kakuro-sum mono">{puzzle.rowSums[r]}→</div>
            {Array.from({ length: n }, (_, c) => {
              const idx = r * n + c;
              const isFix = puzzle.fixed[idx];
              const isSel = !done && selected === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  className={`kakuro-cell mono ${isFix ? 'is-given' : ''} ${isSel ? 'is-selected' : ''} ${done ? 'is-done' : ''}`}
                  disabled={done || isFix}
                  onClick={() => { sound.tap(); setSelected(idx); }}
                >
                  {values[idx] || ''}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="kakuro-keypad">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
          <button
            key={d}
            type="button"
            className="choice-btn mono kakuro-key"
            disabled={done || selected < 0}
            onClick={() => applyDigit(d)}
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          className="choice-btn kakuro-key"
          disabled={done || selected < 0}
          onClick={() => applyDigit(0)}
        >
          消す
        </button>
      </div>
    </div>
  );
}

function isWhiteConnected(n: number, black: Set<number>): boolean {
  let start = -1;
  let whiteCount = 0;
  for (let i = 0; i < n * n; i++) {
    if (!black.has(i)) {
      if (start === -1) start = i;
      whiteCount++;
    }
  }
  if (whiteCount === 0) return false;
  const visited = new Set<number>([start]);
  const q = [start];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (q.length > 0) {
    const cur = q.shift()!;
    const r = Math.floor(cur / n);
    const c = cur % n;
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
      const ni = nr * n + nc;
      if (!black.has(ni) && !visited.has(ni)) {
        visited.add(ni);
        q.push(ni);
      }
    }
  }
  return visited.size === whiteCount;
}

function evaluateHitori(nums: number[], n: number, isBlack: boolean[]) {
  const blackSet = new Set<number>();
  for (let i = 0; i < n * n; i++) if (isBlack[i]) blackSet.add(i);

  let adjError = false;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const i = r * n + c;
      if (!isBlack[i]) continue;
      if (r + 1 < n && isBlack[(r + 1) * n + c]) adjError = true;
      if (c + 1 < n && isBlack[r * n + c + 1]) adjError = true;
    }
  }

  const connError = !isWhiteConnected(n, blackSet);

  let dupPairs = 0;
  for (let r = 0; r < n; r++) {
    const counts = new Map<number, number>();
    for (let c = 0; c < n; c++) {
      const i = r * n + c;
      if (isBlack[i]) continue;
      counts.set(nums[i], (counts.get(nums[i]) ?? 0) + 1);
    }
    for (const cnt of counts.values()) if (cnt > 1) dupPairs += cnt - 1;
  }
  for (let c = 0; c < n; c++) {
    const counts = new Map<number, number>();
    for (let r = 0; r < n; r++) {
      const i = r * n + c;
      if (isBlack[i]) continue;
      counts.set(nums[i], (counts.get(nums[i]) ?? 0) + 1);
    }
    for (const cnt of counts.values()) if (cnt > 1) dupPairs += cnt - 1;
  }

  return { adjError, connError, dupPairs, solved: !adjError && !connError && dupPairs === 0 };
}

export function HitoriMini({ seed, level, isActive, onComplete }: GameProps) {
  const n = level <= 2 ? 3 : level <= 5 ? 4 : 5;

  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const rowPerm = shuffle(rng, Array.from({ length: n }, (_, i) => i));
    const colPerm = shuffle(rng, Array.from({ length: n }, (_, i) => i));
    const symPerm = shuffle(rng, Array.from({ length: n }, (_, i) => i + 1));
    const nums = Array<number>(n * n).fill(1);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        nums[r * n + c] = symPerm[(rowPerm[r] + colPerm[c]) % n];
      }
    }

    const targetBlacks = n === 3 ? 2 : n === 4 ? randInt(rng, 3, 5) : randInt(rng, 5, 7);
    const blacks = new Set<number>();
    const order = shuffle(rng, Array.from({ length: n * n }, (_, i) => i));
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const idx of order) {
      if (blacks.size >= targetBlacks) break;
      const r = Math.floor(idx / n);
      const c = idx % n;
      const touchesBlack = dirs.some(([dr, dc]) => {
        const nr = r + dr;
        const nc = c + dc;
        return nr >= 0 && nr < n && nc >= 0 && nc < n && blacks.has(nr * n + nc);
      });
      if (touchesBlack) continue;
      blacks.add(idx);
      if (!isWhiteConnected(n, blacks)) {
        blacks.delete(idx);
      }
    }

    for (const idx of blacks) {
      const r = Math.floor(idx / n);
      const c = idx % n;
      const candidates: number[] = [];
      for (let j = 0; j < n; j++) {
        const ri = r * n + j;
        if (ri !== idx && !blacks.has(ri)) candidates.push(nums[ri]);
        const ci = j * n + c;
        if (ci !== idx && !blacks.has(ci)) candidates.push(nums[ci]);
      }
      if (candidates.length > 0) {
        nums[idx] = pickOne(rng, candidates);
      }
    }

    return { nums };
  }, [seed, n]);

  const [black, setBlack] = useState<boolean[]>(() => Array<boolean>(n * n).fill(false));
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const status = useMemo(() => evaluateHitori(puzzle.nums, n, black), [puzzle.nums, n, black]);

  const handleToggle = (idx: number) => {
    if (done) return;
    sound.tap();
    const next = [...black];
    next[idx] = !next[idx];
    setBlack(next);

    const res = evaluateHitori(puzzle.nums, n, next);
    if (res.solved) {
      setDone(true);
      sound.correct();
      onComplete({
        correct: true,
        score: 110 + level * 12,
        timeMs: Math.max(400, Date.now() - startRef.current),
        detail: `${n}×${n} ひとりにしてくれ完成`,
      });
    }
  };

  const hasErr = !done && (status.adjError || status.connError);

  return (
    <div className="game-stage">
      <div className={`pill-banner ${hasErr ? 'is-danger' : ''}`}>
        {done
          ? 'ひとりにしてくれ完成！'
          : status.adjError
            ? '黒マス同士は縦横に隣り合えません'
            : status.connError
              ? '白マスが分断されています（すべて一続きにする）'
              : `重複数字を黒く塗る（残り重複 ${status.dupPairs}）`}
      </div>

      <div
        className="hitori-grid"
        style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
      >
        {puzzle.nums.map((val, idx) => (
          <button
            key={idx}
            type="button"
            className={`hitori-cell mono ${black[idx] ? 'is-black' : ''} ${done && !black[idx] ? 'is-done' : ''}`}
            disabled={done}
            onClick={() => handleToggle(idx)}
            aria-pressed={black[idx]}
          >
            {val}
          </button>
        ))}
      </div>
    </div>
  );
}
