import { useEffect, useMemo, useRef, useState } from 'react';
import { createRng, pickOne, randInt, shuffle } from '../engine/random';
import { sound } from '../engine/sound';
import type { GameProps } from '../types/game';

export function SpatialSuite(props: GameProps) {
  const { variant = 'area-compare' } = props;
  if (variant === 'cube-count-3d') return <CubeCount3D {...props} />;
  if (variant === 'symmetry-complete') return <SymmetryComplete {...props} />;
  if (variant === 'symmetry-vertical') return <SymmetryComplete {...props} vertical />;
  if (variant === 'compass-nav') return <CompassNav {...props} />;
  if (variant === 'silhouette') return <SilhouetteMatch {...props} />;
  if (variant === 'grid-match') return <DotGridMatch {...props} />;
  if (variant === 'path-maze') return <PathMaze {...props} />;
  if (variant === 'centroid') return <CentroidGuess {...props} />;
  return <AreaCompare {...props} />;
}

type Cell = [number, number];

function growPolyomino(rng: () => number, count: number): Cell[] {
  const dirs: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const cells: Cell[] = [[0, 0]];
  const seen = new Set<string>(['0,0']);
  let guard = 0;
  while (cells.length < count && guard < 200) {
    guard++;
    const [bx, by] = pickOne(rng, cells);
    const [dx, dy] = pickOne(rng, dirs);
    const nx = bx + dx;
    const ny = by + dy;
    const k = `${nx},${ny}`;
    if (!seen.has(k) && Math.abs(nx) <= 4 && Math.abs(ny) <= 4) {
      seen.add(k);
      cells.push([nx, ny]);
    }
  }
  const minX = Math.min(...cells.map((c) => c[0]));
  const minY = Math.min(...cells.map((c) => c[1]));
  return cells.map(([x, y]) => [x - minX, y - minY]);
}

function PolyMiniSvg({ cells, color }: { cells: Cell[]; color: string }) {
  const w = Math.max(...cells.map((c) => c[0])) + 1;
  const h = Math.max(...cells.map((c) => c[1])) + 1;
  const s = 16;
  const vb = Math.max(w, h, 4) * s + 16;
  const ox = (vb - w * s) / 2;
  const oy = (vb - h * s) / 2;
  return (
    <svg width="110" height="110" viewBox={`0 0 ${vb} ${vb}`} aria-hidden="true">
      {cells.map(([x, y], i) => (
        <rect
          key={i}
          x={ox + x * s + 1}
          y={oy + y * s + 1}
          width={s - 2}
          height={s - 2}
          rx="3"
          fill={color}
          stroke="rgba(255,255,255,0.3)"
          strokeWidth="1"
        />
      ))}
    </svg>
  );
}

function AreaCompare({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const base = Math.min(18, 6 + level);
    const diff = level <= 3 ? 2 : 1;
    const leftBigger = rng() < 0.5;
    const leftCount = leftBigger ? base + diff : base;
    const rightCount = leftBigger ? base : base + diff;
    return {
      left: growPolyomino(rng, leftCount),
      right: growPolyomino(rng, rightCount),
      leftCount,
      rightCount,
      answer: leftBigger ? ('left' as const) : ('right' as const),
    };
  }, [seed, level]);

  const [picked, setPicked] = useState<'left' | 'right' | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handlePick = (side: 'left' | 'right') => {
    if (done) return;
    setPicked(side);
    setDone(true);
    const ok = side === puzzle.answer;
    if (ok) sound.correct();
    else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 90 + level * 10 : 20,
      timeMs: Math.max(300, Date.now() - startRef.current),
      detail: `左 ${puzzle.leftCount}マス ／ 右 ${puzzle.rightCount}マス`,
    });
  };

  return (
    <div className="game-stage">
      <div className="dual-pair-box">
        <div className="area-panel">
          <PolyMiniSvg cells={puzzle.left} color="#06b6d4" />
          <span className="area-label mono">{done ? `${puzzle.leftCount}マス` : '左'}</span>
        </div>
        <div className="area-panel">
          <PolyMiniSvg cells={puzzle.right} color="#8b5cf6" />
          <span className="area-label mono">{done ? `${puzzle.rightCount}マス` : '右'}</span>
        </div>
      </div>

      <div className="choice-grid cols-2">
        {(['left', 'right'] as const).map((side) => {
          let cls = 'choice-btn';
          if (done) {
            if (side === puzzle.answer) cls += ' is-correct';
            else if (picked === side) cls += ' is-wrong';
          }
          return (
            <button
              key={side}
              type="button"
              className={cls}
              disabled={done}
              onClick={() => handlePick(side)}
            >
              {side === 'left' ? '左が大きい' : '右が大きい'}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CubeCount3D({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    // Scales base dimensions & height: 3x3 -> 4x4 -> 5x5
    const dim = level <= 3 ? 3 : level <= 6 ? 4 : 5;
    const maxH = Math.min(5, 2 + Math.floor(level / 2));
    // Monotonic heightmap (back-left tallest, front-right lowest) so hidden support cubes are 100% unambiguous
    const heights: number[][] = Array.from({ length: dim }, () => Array<number>(dim).fill(0));
    let total = 0;
    for (let r = 0; r < dim; r++) {
      for (let c = 0; c < dim; c++) {
        const up = r > 0 ? heights[r - 1][c] : maxH;
        const left = c > 0 ? heights[r][c - 1] : maxH;
        const cap = Math.min(up, left);
        const h = r === 0 && c === 0 ? Math.max(2, randInt(rng, 2, maxH)) : randInt(rng, 0, cap);
        heights[r][c] = h;
        total += h;
      }
    }
    if (total < 4) {
      heights[0][0] = 2;
      heights[0][1] = 1;
      heights[1][0] = 1;
      total = heights.flat().reduce((a, b) => a + b, 0);
    }

    const cubes: { x: number; y: number; z: number }[] = [];
    for (let r = 0; r < dim; r++) {
      for (let c = 0; c < dim; c++) {
        for (let z = 0; z < heights[r][c]; z++) {
          cubes.push({ x: c, y: r, z });
        }
      }
    }
    // Painter's algorithm sort: back-to-front, bottom-to-top
    cubes.sort((a, b) => a.x + a.y - (b.x + b.y) || a.z - b.z);

    const opts = new Set<number>([total]);
    const deltas = [-3, -2, -1, 1, 2, 3];
    while (opts.size < 4) {
      const cand = total + pickOne(rng, deltas);
      if (cand >= 3) opts.add(cand);
    }
    return { cubes, total, dim, choices: shuffle(rng, Array.from(opts)) };
  }, [seed, level]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handlePick = (n: number) => {
    if (done) return;
    setPicked(n);
    setDone(true);
    const ok = n === puzzle.total;
    if (ok) sound.correct();
    else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 100 + level * 12 : 20,
      timeMs: Math.max(400, Date.now() - startRef.current),
      detail: `積み木の総数は ${puzzle.total}個`,
    });
  };

  const scale = puzzle.dim >= 5 ? 0.72 : puzzle.dim === 4 ? 0.86 : 1;
  const dx = Math.round(22 * scale);
  const dy = Math.round(13 * scale);
  const dz = Math.round(22 * scale);

  return (
    <div className="game-stage">
      <div className="pill-banner">
        {puzzle.dim}×{puzzle.dim} 盤面 — 隠れた土台も含めて全部で何個？
      </div>

      <svg className="iso-stack-svg" viewBox="0 0 240 175" role="img" aria-label="3D積み木">
        {puzzle.cubes.map(({ x, y, z }, idx) => {
          const sx = 120 + (x - y) * dx;
          const sy = (puzzle.dim >= 5 ? 74 : 88) + (x + y) * dy - z * dz;
          return (
            <g key={idx}>
              <polygon
                points={`${sx},${sy - dz} ${sx + dx},${sy - dz + dy} ${sx},${sy - dz + 2 * dy} ${sx - dx},${sy - dz + dy}`}
                fill="#e0f2fe"
                stroke="#0f172a"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              <polygon
                points={`${sx - dx},${sy - dz + dy} ${sx},${sy - dz + 2 * dy} ${sx},${sy + 2 * dy} ${sx - dx},${sy + dy}`}
                fill="#38bdf8"
                stroke="#0f172a"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              <polygon
                points={`${sx},${sy - dz + 2 * dy} ${sx + dx},${sy - dz + dy} ${sx + dx},${sy + dy} ${sx},${sy + 2 * dy}`}
                fill="#0284c7"
                stroke="#0f172a"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </g>
          );
        })}
      </svg>

      <div className="choice-grid cols-2">
        {puzzle.choices.map((c) => {
          let cls = 'choice-btn mono';
          if (done) {
            if (c === puzzle.total) cls += ' is-correct';
            else if (picked === c) cls += ' is-wrong';
          }
          return (
            <button
              key={c}
              type="button"
              className={cls}
              disabled={done}
              onClick={() => handlePick(c)}
            >
              {c}個
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SymmetryComplete({
  seed,
  level,
  vertical = false,
  isActive,
  onComplete,
}: GameProps & { vertical?: boolean }) {
  // Scales cols & rows: horizontal 6x4..12x7, vertical 4x6..7x10
  const half = Math.min(vertical ? 5 : 6, 3 + Math.floor((level - 1) / 3));
  const other = Math.min(7, 4 + Math.floor((level - 1) / 3));
  const cols = vertical ? other : half * 2;
  const rows = vertical ? half * 2 : other;

  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const srcSet = new Set<string>();
    const targetCells = Math.min(half * other - 2, 5 + Math.floor(level * 0.7));
    while (srcSet.size < targetCells) {
      const r = vertical ? randInt(rng, 0, half - 1) : randInt(rng, 0, rows - 1);
      const c = vertical ? randInt(rng, 0, cols - 1) : randInt(rng, 0, half - 1);
      srcSet.add(`${r},${c}`);
    }
    const srcArr = Array.from(srcSet).map((s) => s.split(',').map(Number) as [number, number]);
    const missingSrc = pickOne(rng, srcArr);
    const answerKey = vertical
      ? `${rows - 1 - missingSrc[0]},${missingSrc[1]}`
      : `${missingSrc[0]},${cols - 1 - missingSrc[1]}`;

    const filled = new Set<string>();
    for (const [r, c] of srcArr) {
      filled.add(`${r},${c}`);
      const rk = vertical ? `${rows - 1 - r},${c}` : `${r},${cols - 1 - c}`;
      if (rk !== answerKey) filled.add(rk);
    }
    return { filled, answerKey };
  }, [seed, level, half, other, rows, cols, vertical]);

  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handleTap = (r: number, c: number) => {
    if (done) return;
    if (vertical ? r < half : c < half) return;
    const key = `${r},${c}`;
    if (puzzle.filled.has(key)) return;
    setPicked(key);
    setDone(true);
    const ok = key === puzzle.answerKey;
    if (ok) sound.correct();
    else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 100 : 0,
      timeMs: Math.max(300, Date.now() - startRef.current),
      detail: ok ? '線対称を補完' : '正しい欠けマスを表示中',
    });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">
        {vertical
          ? '中央の横軸で上下対称になるよう、下側の欠けマスをタップ'
          : '中央の縦軸で左右対称になるよう、右側の欠けマスをタップ'}
      </div>

      <div
        className="sym-grid"
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          maxWidth: vertical ? 248 : 296,
        }}
      >
        {Array.from({ length: rows * cols }, (_, idx) => {
          const r = Math.floor(idx / cols);
          const c = idx % cols;
          const key = `${r},${c}`;
          const isFilled = puzzle.filled.has(key);
          const isAxis = vertical ? r === half : c === half;
          const isLockedHalf = vertical ? r < half : c < half;
          const isAnswer = key === puzzle.answerKey;
          let cls = 'sym-cell';
          if (isFilled) cls += ' is-filled';
          if (isAxis) cls += vertical ? ' is-axis-h' : ' is-axis';
          if (done && isAnswer) cls += ' is-correct';
          else if (done && picked === key) cls += ' is-wrong';
          return (
            <button
              key={key}
              type="button"
              className={cls}
              disabled={done || isLockedHalf || isFilled}
              onClick={() => handleTap(r, c)}
              aria-label={`行${r + 1}列${c + 1}`}
            />
          );
        })}
      </div>
    </div>
  );
}

const CARDINALS = ['北', '東', '南', '西'] as const;
const TURNS = [
  { label: '右へ90°', delta: 1 },
  { label: '左へ90°', delta: 3 },
  { label: '180°反転', delta: 2 },
];

function CompassNav({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const startIdx = randInt(rng, 0, 3);
    const stepCount = 2 + Math.floor(level / 2);
    const steps: typeof TURNS = [];
    let cur = startIdx;
    for (let i = 0; i < stepCount; i++) {
      const t = pickOne(rng, TURNS);
      steps.push(t);
      cur = (cur + t.delta) % 4;
    }
    return { start: CARDINALS[startIdx], steps, answer: CARDINALS[cur] };
  }, [seed, level]);

  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handlePick = (dir: string) => {
    if (done) return;
    setPicked(dir);
    setDone(true);
    const ok = dir === puzzle.answer;
    if (ok) sound.correct();
    else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 95 + level * 10 : 20,
      timeMs: Math.max(300, Date.now() - startRef.current),
      detail: `最終方角：${puzzle.answer}`,
    });
  };

  return (
    <div className="game-stage">
      <div className="target-badge">
        <span>最初の向き</span>
        <strong>{puzzle.start}</strong>
      </div>

      <div className="roll-steps">
        {puzzle.steps.map((s, i) => (
          <div key={i} className="roll-chip">
            <span className="roll-text">{s.label}</span>
          </div>
        ))}
      </div>

      <div className="choice-grid cols-2">
        {CARDINALS.map((d) => {
          let cls = 'choice-btn';
          if (done) {
            if (d === puzzle.answer) cls += ' is-correct';
            else if (picked === d) cls += ' is-wrong';
          }
          return (
            <button
              key={d}
              type="button"
              className={cls}
              disabled={done}
              onClick={() => handlePick(d)}
            >
              {d}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SilhouetteMatch({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const count = Math.min(8, 4 + Math.floor(level / 2));
    const base = growPolyomino(rng, count);
    const norm = (cs: Cell[]) => {
      const mx = Math.min(...cs.map((c) => c[0]));
      const my = Math.min(...cs.map((c) => c[1]));
      return cs
        .map(([x, y]): Cell => [x - mx, y - my])
        .sort((a, b) => (a[1] !== b[1] ? a[1] - b[1] : a[0] - b[0]));
    };
    const rot = (cs: Cell[], k: number) => {
      let cur = cs;
      for (let i = 0; i < k; i++) cur = cur.map(([x, y]): Cell => [-y, x]);
      return norm(cur);
    };
    const keyOf = (cs: Cell[]) => norm(cs).map(([x, y]) => `${x},${y}`).join(';');
    const targetRot = randInt(rng, 1, 3);
    const correct = rot(base, targetRot);
    const baseRots = new Set([0, 1, 2, 3].map((k) => keyOf(rot(base, k))));

    const distractors: Cell[][] = [];
    const seen = new Set<string>(baseRots);
    let guard = 0;
    while (distractors.length < 3 && guard < 120) {
      guard++;
      const alt = growPolyomino(rng, count);
      const k = keyOf(alt);
      if (!seen.has(k)) {
        seen.add(k);
        distractors.push(alt);
      }
    }
    const opts = shuffle(rng, [
      { cells: correct, isCorrect: true },
      ...distractors.map((cells) => ({ cells, isCorrect: false })),
    ]);
    return { base, opts };
  }, [seed, level]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const renderSil = (cells: Cell[], size = 76) => {
    const w = Math.max(...cells.map((c) => c[0])) + 1;
    const h = Math.max(...cells.map((c) => c[1])) + 1;
    const s = 18;
    const vb = Math.max(w, h, 4) * s + 16;
    const ox = (vb - w * s) / 2;
    const oy = (vb - h * s) / 2;
    return (
      <svg width={size} height={size} viewBox={`0 0 ${vb} ${vb}`} aria-hidden="true">
        {cells.map(([x, y], i) => (
          <rect
            key={i}
            x={ox + x * s}
            y={oy + y * s}
            width={s + 0.5}
            height={s + 0.5}
            fill="currentColor"
          />
        ))}
      </svg>
    );
  };

  const handlePick = (i: number) => {
    if (done) return;
    setPicked(i);
    setDone(true);
    const ok = puzzle.opts[i].isCorrect;
    if (ok) sound.correct();
    else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 95 + level * 10 : 20,
      timeMs: Math.max(300, Date.now() - startRef.current),
      detail: ok ? 'シルエット一致' : '回転で重なるシルエットが正解',
    });
  };

  return (
    <div className="game-stage">
      <div className="rotation-reference">
        <span className="ref-label">基準シルエット</span>
        {renderSil(puzzle.base, 92)}
      </div>

      <div className="choice-grid cols-2">
        {puzzle.opts.map((opt, i) => {
          let cls = 'choice-btn shape-choice';
          if (done) {
            if (opt.isCorrect) cls += ' is-correct';
            else if (picked === i) cls += ' is-wrong';
          }
          return (
            <button
              key={i}
              type="button"
              className={cls}
              disabled={done}
              onClick={() => handlePick(i)}
            >
              {renderSil(opt.cells, 72)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function DotGridMatch({ seed, level, isActive, onComplete }: GameProps) {
  // Scales 4x4 -> 5x5 -> 6x6 -> 7x7
  const n = Math.min(7, 4 + Math.floor((level - 1) / 3));

  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const dotCount = Math.min(n * n - 3, 4 + Math.floor(level * 0.6));
    const all = shuffle(
      rng,
      Array.from({ length: n * n }, (_, i) => i)
    );
    const base = all.slice(0, dotCount).sort((a, b) => a - b);
    const rotDots = (dots: number[]) =>
      dots
        .map((idx) => {
          const r = Math.floor(idx / n);
          const c = idx % n;
          return c * n + (n - 1 - r);
        })
        .sort((a, b) => a - b);

    const correct = rotDots(base);
    const keyOf = (d: number[]) => d.join(',');
    const seen = new Set<string>([keyOf(correct)]);
    const distractors: number[][] = [];
    let guard = 0;
    while (distractors.length < 3 && guard < 120) {
      guard++;
      const mut = [...correct];
      const remIdx = randInt(rng, 0, mut.length - 1);
      const free = Array.from({ length: n * n }, (_, i) => i).filter((x) => !mut.includes(x));
      mut[remIdx] = pickOne(rng, free);
      mut.sort((a, b) => a - b);
      const k = keyOf(mut);
      if (!seen.has(k)) {
        seen.add(k);
        distractors.push(mut);
      }
    }
    const opts = shuffle(rng, [
      { dots: correct, isCorrect: true },
      ...distractors.map((dots) => ({ dots, isCorrect: false })),
    ]);
    return { base, opts };
  }, [seed, level, n]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const renderDots = (dots: number[], size = 76) => {
    const step = 100 / (n + 1);
    const set = new Set(dots);
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
        {Array.from({ length: n * n }, (_, idx) => {
          const r = Math.floor(idx / n);
          const c = idx % n;
          const on = set.has(idx);
          return (
            <circle
              key={idx}
              cx={(c + 1) * step}
              cy={(r + 1) * step}
              r={on ? 6.2 : 2.2}
              fill={on ? 'currentColor' : 'var(--border-strong)'}
            />
          );
        })}
      </svg>
    );
  };

  const handlePick = (i: number) => {
    if (done) return;
    setPicked(i);
    setDone(true);
    const ok = puzzle.opts[i].isCorrect;
    if (ok) sound.correct();
    else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 95 + level * 10 : 20,
      timeMs: Math.max(300, Date.now() - startRef.current),
      detail: '時計回り90°回転したドット配置',
    });
  };

  return (
    <div className="game-stage">
      <div className="rotation-reference">
        <span className="ref-label">時計回りに90°回転すると？</span>
        {renderDots(puzzle.base, 90)}
      </div>

      <div className="choice-grid cols-2">
        {puzzle.opts.map((opt, i) => {
          let cls = 'choice-btn shape-choice';
          if (done) {
            if (opt.isCorrect) cls += ' is-correct';
            else if (picked === i) cls += ' is-wrong';
          }
          return (
            <button
              key={i}
              type="button"
              className={cls}
              disabled={done}
              onClick={() => handlePick(i)}
            >
              {renderDots(opt.dots, 74)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PathMaze({ seed, level, onComplete }: GameProps) {
  // Scales 4x4 -> 5x5 -> 6x6 -> 7x7
  const size = Math.min(7, 4 + Math.floor((level - 1) / 3));
  const targetLen = Math.min(size * size - 3, 5 + Math.floor(level * 0.7));
  const showMs = Math.max(1150, 2150 - level * 60);

  const path = useMemo(() => {
    const rng = createRng(seed);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let attempt = 0; attempt < 80; attempt++) {
      const startR = randInt(rng, 0, size - 1);
      const startC = randInt(rng, 0, size - 1);
      const cur: number[] = [startR * size + startC];
      const visited = new Set<number>(cur);
      while (cur.length < targetLen) {
        const last = cur[cur.length - 1];
        const r = Math.floor(last / size);
        const c = last % size;
        const nexts = dirs
          .map(([dr, dc]) => [r + dr, c + dc])
          .filter(([nr, nc]) => nr >= 0 && nr < size && nc >= 0 && nc < size)
          .map(([nr, nc]) => nr * size + nc)
          .filter((ni) => !visited.has(ni));
        if (nexts.length === 0) break;
        const pick = pickOne(rng, nexts);
        visited.add(pick);
        cur.push(pick);
      }
      if (cur.length === targetLen) return cur;
    }
    return [0, 1, 2, 2 + size, 2 + 2 * size].slice(0, targetLen);
  }, [seed, size, targetLen]);

  const [phase, setPhase] = useState<'ready' | 'show' | 'trace' | 'done'>('ready');
  const [traced, setTraced] = useState<number[]>([path[0]]);
  const [wrongIdx, setWrongIdx] = useState<number | null>(null);
  const startRef = useRef<number>(Date.now());

  const handleStart = () => {
    if (phase !== 'ready') return;
    sound.tap();
    setPhase('show');
  };

  useEffect(() => {
    if (phase !== 'show') return;
    sound.flash(2);
    const t = window.setTimeout(() => {
      setPhase('trace');
      startRef.current = Date.now();
    }, showMs);
    return () => window.clearTimeout(t);
  }, [phase, showMs]);

  const handleTap = (idx: number) => {
    if (phase !== 'trace' || traced.includes(idx)) return;
    const expected = path[traced.length];
    if (idx === expected) {
      const next = [...traced, idx];
      setTraced(next);
      sound.flash(next.length % 7);
      if (next.length === path.length) {
        setPhase('done');
        sound.correct();
        onComplete({
          correct: true,
          score: 100 + level * 12,
          timeMs: Math.max(350, Date.now() - startRef.current),
          detail: `${path.length}マスの経路を再現`,
        });
      }
    } else {
      setWrongIdx(idx);
      setPhase('done');
      sound.wrong();
      onComplete({
        correct: false,
        score: 20,
        timeMs: Math.max(350, Date.now() - startRef.current),
        detail: `${traced.length - 1}/${path.length - 1}手まで正解`,
      });
    }
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">
        {phase === 'show'
          ? 'SからGへの経路を記憶'
          : phase === 'trace'
            ? `Sから順番に辿る（残り ${path.length - traced.length}）`
            : phase === 'done'
              ? wrongIdx === null
                ? 'ルート完走'
                : '正解のルート'
              : `準備できたらスタート（${(showMs / 1000).toFixed(1)}秒表示 / ${path.length}マス）`}
      </div>

      <div
        className="memory-grid"
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: size * size }, (_, idx) => {
          const pos = path.indexOf(idx);
          const isStart = idx === path[0];
          const isGoal = idx === path[path.length - 1];
          const isLit = phase === 'show' && pos !== -1;
          const isPicked = traced.includes(idx);
          const isReveal = phase === 'done' && wrongIdx !== null && pos !== -1 && !isPicked;
          let cls = 'memory-cell mono';
          if (isLit) cls += ' is-lit';
          if (isPicked) cls += ' is-picked';
          if (wrongIdx === idx) cls += ' is-wrong';
          if (isReveal) cls += ' is-reveal';

          return (
            <button
              key={idx}
              type="button"
              className={cls}
              disabled={phase !== 'trace' || isPicked}
              onClick={() => handleTap(idx)}
            >
              {isStart ? 'S' : isGoal ? 'G' : isLit || isReveal ? pos + 1 : ''}
            </button>
          );
        })}
      </div>

      {phase === 'ready' && (
        <button type="button" className="primary-action-btn" onClick={handleStart}>
          スタート（ルートを表示）
        </button>
      )}
    </div>
  );
}

function CentroidGuess({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const count = Math.min(7, 3 + Math.floor(level / 2));
    const pts: [number, number][] = [];
    for (let i = 0; i < count; i++) {
      pts.push([randInt(rng, 24, 176), randInt(rng, 22, 138)]);
    }
    const cx = Math.round(pts.reduce((s, p) => s + p[0], 0) / pts.length);
    const cy = Math.round(pts.reduce((s, p) => s + p[1], 0) / pts.length);

    const spread = Math.max(16, 38 - level * 1.8);
    const baseOffsets: [number, number][] = [
      [spread, -spread * 0.7],
      [-spread, spread * 0.7],
      [spread * 0.8, spread * 0.9],
      [-spread * 0.9, -spread * 0.8],
    ];
    const offsets: [number, number][] = shuffle(rng, baseOffsets).slice(0, 3);

    const labels = ['A', 'B', 'C', 'D'];
    const raw = shuffle(rng, [
      { x: cx, y: cy, isCorrect: true },
      ...offsets.map(([dx, dy]) => ({
        x: Math.max(18, Math.min(182, Math.round(cx + dx))),
        y: Math.max(18, Math.min(142, Math.round(cy + dy))),
        isCorrect: false,
      })),
    ]).map((p, i) => ({ ...p, label: labels[i] }));

    const answer = raw.find((p) => p.isCorrect)!.label;
    return { pts, candidates: raw, answer };
  }, [seed, level]);

  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handlePick = (label: string) => {
    if (done) return;
    setPicked(label);
    setDone(true);
    const ok = label === puzzle.answer;
    if (ok) sound.correct();
    else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 95 + level * 10 : 20,
      timeMs: Math.max(300, Date.now() - startRef.current),
      detail: `重心に最も近い点：${puzzle.answer}`,
    });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">青い点群の重心（平均位置）はどれ？</div>

      <svg className="centroid-svg" viewBox="0 0 200 160" role="img" aria-label="点群の重心">
        <rect x="2" y="2" width="196" height="156" rx="10" fill="var(--surface-elevated)" stroke="var(--border-subtle)" />
        {puzzle.pts.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="5.5" fill="#06b6d4" />
        ))}
        {puzzle.candidates.map((c) => {
          const fill =
            done && c.isCorrect
              ? '#10b981'
              : done && picked === c.label
                ? '#ef4444'
                : 'var(--text-primary)';
          return (
            <g key={c.label} transform={`translate(${c.x}, ${c.y})`}>
              <circle r="10" fill={fill} />
              <text
                y="3.5"
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--bg-app)"
              >
                {c.label}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="choice-grid cols-2">
        {puzzle.candidates.map((c) => {
          let cls = 'choice-btn mono';
          if (done) {
            if (c.isCorrect) cls += ' is-correct';
            else if (picked === c.label) cls += ' is-wrong';
          }
          return (
            <button
              key={c.label}
              type="button"
              className={cls}
              disabled={done}
              onClick={() => handlePick(c.label)}
            >
              {c.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
