import { useEffect, useMemo, useRef, useState } from 'react';
import { createRng, pickOne, randInt, shuffle } from '../engine/random';
import { sound } from '../engine/sound';
import type { GameProps } from '../types/game';

type Cell = [number, number];

const CHIRAL_SHAPES: Cell[][] = [
  [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]],
  [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]],
  [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3]],
  [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]],
  [[0, 0], [0, 1], [1, 1], [0, 2], [0, 3]],
  [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2]],
  [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2], [2, 1]],
  [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2], [1, 0]],
];

const ACCENT_COLORS = ['#06b6d4', '#8b5cf6', '#f59e0b', '#10b981', '#ec4899'];

function normalize(cells: Cell[]): Cell[] {
  const minX = Math.min(...cells.map((c) => c[0]));
  const minY = Math.min(...cells.map((c) => c[1]));
  return cells
    .map(([x, y]): Cell => [x - minX, y - minY])
    .sort((a, b) => (a[1] !== b[1] ? a[1] - b[1] : a[0] - b[0]));
}

function rotate90(cells: Cell[], times: number): Cell[] {
  let cur = cells;
  for (let i = 0; i < ((times % 4) + 4) % 4; i++) {
    cur = cur.map(([x, y]): Cell => [-y, x]);
  }
  return normalize(cur);
}

function mirrorX(cells: Cell[]): Cell[] {
  return normalize(cells.map(([x, y]): Cell => [-x, y]));
}

function shapeKey(cells: Cell[]): string {
  return normalize(cells)
    .map(([x, y]) => `${x},${y}`)
    .join(';');
}

function ShapeSvg({ cells, color, size = 84 }: { cells: Cell[]; color: string; size?: number }) {
  const norm = normalize(cells);
  const maxX = Math.max(...norm.map((c) => c[0]));
  const maxY = Math.max(...norm.map((c) => c[1]));
  const w = maxX + 1;
  const h = maxY + 1;
  const cellSize = 18;
  const pad = 10;
  const vbW = Math.max(w, h, 4) * cellSize + pad * 2;
  const offsetX = (vbW - w * cellSize) / 2;
  const offsetY = (vbW - h * cellSize) / 2;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${vbW} ${vbW}`} aria-hidden="true">
      {norm.map(([x, y], i) => (
        <rect
          key={i}
          x={offsetX + x * cellSize + 1.5}
          y={offsetY + y * cellSize + 1.5}
          width={cellSize - 3}
          height={cellSize - 3}
          rx={4}
          fill={color}
          stroke="rgba(255,255,255,0.28)"
          strokeWidth={1.2}
        />
      ))}
    </svg>
  );
}

function isChiral(cells: Cell[]): boolean {
  const rotKeys = new Set<string>([0, 1, 2, 3].map((r) => shapeKey(rotate90(cells, r))));
  const mirrored = mirrorX(cells);
  return ![0, 1, 2, 3].some((r) => rotKeys.has(shapeKey(rotate90(mirrored, r))));
}

function generateProceduralChiralShape(rng: () => number, targetCells: number): Cell[] {
  const dirs: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const bound = targetCells >= 9 ? 4 : 3;
  for (let attempt = 0; attempt < 80; attempt++) {
    const cells: Cell[] = [[0, 0]];
    const occupied = new Set<string>(['0,0']);
    while (cells.length < targetCells) {
      const [bx, by] = pickOne(rng, cells);
      const [dx, dy] = pickOne(rng, dirs);
      const nx = bx + dx;
      const ny = by + dy;
      const k = `${nx},${ny}`;
      if (!occupied.has(k) && Math.abs(nx) <= bound && Math.abs(ny) <= bound) {
        occupied.add(k);
        cells.push([nx, ny]);
      }
    }
    const norm = normalize(cells);
    if (isChiral(norm)) return norm;
  }
  return pickOne(rng, CHIRAL_SHAPES);
}

export function MentalRotation({
  seed,
  level,
  variant = 'rotate',
  isActive,
  onComplete,
}: GameProps) {
  if (variant === 'piece-fit') {
    return <PieceFitCore seed={seed} level={level} isActive={isActive} onComplete={onComplete} />;
  }

  const findMirror = variant === 'find-mirror';
  const force180 = variant === 'rotate-180';

  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const cellCount = Math.min(11, 5 + Math.floor((level - 1) / 2));
    const base = rotate90(generateProceduralChiralShape(rng, cellCount), randInt(rng, 0, 3));
    const color = pickOne(rng, ACCENT_COLORS);

    if (findMirror) {
      const mirrored = rotate90(mirrorX(base), randInt(rng, 0, 3));
      const rots = shuffle(rng, [0, 1, 2, 3]).map((r) => rotate90(base, r));
      const seen = new Set<string>([shapeKey(mirrored)]);
      const normals: Cell[][] = [];
      for (const s of rots) {
        const k = shapeKey(s);
        if (!seen.has(k)) {
          seen.add(k);
          normals.push(s);
        }
        if (normals.length === 3) break;
      }
      while (normals.length < 3) normals.push(rotate90(base, normals.length + 1));

      const options = shuffle(rng, [
        { cells: mirrored, isCorrect: true, label: '鏡像（裏返し）' },
        ...normals.map((cells) => ({ cells, isCorrect: false, label: '回転体' })),
      ]);
      return { base, color, options };
    }

    const answerRot = force180 ? 2 : randInt(rng, 1, 3);
    const correctShape = rotate90(base, answerRot);
    const distractors: Cell[][] = [];
    const seen = new Set<string>([shapeKey(correctShape)]);

    if (force180) {
      // Include 90/270 rotations & mirror as crisp distractors for 180° mode
      for (const cand of [rotate90(base, 1), rotate90(base, 3), rotate90(mirrorX(base), 2), mirrorX(base)]) {
        const k = shapeKey(cand);
        if (!seen.has(k)) {
          seen.add(k);
          distractors.push(cand);
        }
        if (distractors.length === 3) break;
      }
    } else {
      const mirroredBase = mirrorX(base);
      const mirroredRotations = shuffle(rng, [0, 1, 2, 3]).map((r) => rotate90(mirroredBase, r));
      for (const m of mirroredRotations) {
        const k = shapeKey(m);
        if (!seen.has(k)) {
          seen.add(k);
          distractors.push(m);
        }
        if (distractors.length === 3) break;
      }
    }
    while (distractors.length < 3) {
      const alt = rotate90(generateProceduralChiralShape(rng, cellCount), randInt(rng, 0, 3));
      const k = shapeKey(alt);
      if (!seen.has(k) && k !== shapeKey(base)) {
        seen.add(k);
        distractors.push(alt);
      }
    }

    const options = shuffle(rng, [
      { cells: correctShape, isCorrect: true, label: `回転角 ${answerRot * 90}°` },
      ...distractors.map((cells) => ({ cells, isCorrect: false, label: '不一致' })),
    ]);

    return { base, color, options };
  }, [seed, level, findMirror, force180]);

  const [pickedIdx, setPickedIdx] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handlePick = (idx: number) => {
    if (done) return;
    setPickedIdx(idx);
    setDone(true);
    const chosen = puzzle.options[idx];
    if (chosen.isCorrect) sound.correct();
    else sound.wrong();

    const timeMs = Math.max(300, Date.now() - startRef.current);
    const answerOpt = puzzle.options.find((o) => o.isCorrect);
    onComplete({
      correct: chosen.isCorrect,
      score: chosen.isCorrect ? 95 + level * 10 : 20,
      timeMs,
      detail: answerOpt?.label ?? '',
    });
  };

  return (
    <div className="game-stage">
      <div className="rotation-reference">
        <span className="ref-label">
          {findMirror
            ? '基準（裏返しを1つ見つける）'
            : force180
              ? '基準図形（180°回転を選ぶ）'
              : '基準図形'}
        </span>
        <ShapeSvg cells={puzzle.base} color={puzzle.color} size={98} />
      </div>

      <div className="choice-grid cols-2">
        {puzzle.options.map((opt, idx) => {
          let cls = 'choice-btn shape-choice';
          if (done) {
            if (opt.isCorrect) cls += ' is-correct';
            else if (pickedIdx === idx) cls += ' is-wrong';
          }
          return (
            <button
              key={idx}
              type="button"
              className={cls}
              disabled={done}
              onClick={() => handlePick(idx)}
            >
              <ShapeSvg cells={opt.cells} color={puzzle.color} size={76} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PieceFitCore({
  seed,
  level,
  isActive,
  onComplete,
}: Omit<GameProps, 'variant'>) {
  const dim = level <= 3 ? 4 : 5;
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const holeCount = Math.min(dim * dim - 4, 4 + Math.floor(level / 2));
    const hole = normalize(generateProceduralChiralShape(rng, holeCount));
    const maxX = Math.max(...hole.map((c) => c[0]));
    const maxY = Math.max(...hole.map((c) => c[1]));
    const ox = Math.max(0, Math.floor((dim - (maxX + 1)) / 2));
    const oy = Math.max(0, Math.floor((dim - (maxY + 1)) / 2));
    const holeSet = new Set(hole.map(([x, y]) => `${x + ox},${y + oy}`));
    const color = pickOne(rng, ACCENT_COLORS);

    const rot = randInt(rng, 0, 3);
    const correct = rotate90(hole, rot);
    const seen = new Set<string>([shapeKey(correct)]);
    const distractors: Cell[][] = [];
    const candPool = [
      rotate90(mirrorX(hole), 0),
      rotate90(mirrorX(hole), 1),
      generateProceduralChiralShape(rng, holeCount),
      generateProceduralChiralShape(rng, Math.max(4, holeCount - 1)),
    ];
    for (const c of candPool) {
      const k = shapeKey(c);
      if (!seen.has(k) && ![0, 1, 2, 3].some((r) => shapeKey(rotate90(hole, r)) === k)) {
        seen.add(k);
        distractors.push(c);
      }
      if (distractors.length === 3) break;
    }
    while (distractors.length < 3) {
      const alt = generateProceduralChiralShape(rng, holeCount + 1);
      const k = shapeKey(alt);
      if (!seen.has(k)) {
        seen.add(k);
        distractors.push(alt);
      }
    }
    const options = shuffle(rng, [
      { cells: correct, isCorrect: true },
      ...distractors.map((cells) => ({ cells, isCorrect: false })),
    ]);
    return { holeSet, color, options };
  }, [seed, level, dim]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handlePick = (idx: number) => {
    if (done) return;
    setPicked(idx);
    setDone(true);
    const ok = puzzle.options[idx].isCorrect;
    if (ok) sound.correct();
    else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 100 : 0,
      timeMs: Math.max(300, Date.now() - startRef.current),
      detail: ok ? '欠けスペースにぴったり一致' : '回転してはまるピースが正解',
    });
  };

  return (
    <div className="game-stage">
      <div className="rotation-reference">
        <span className="ref-label">白い空きスペースにはまるピースは？（回転可）</span>
        <svg width="96" height="96" viewBox={`0 0 ${dim * 20 + 8} ${dim * 20 + 8}`} aria-hidden="true">
          {Array.from({ length: dim * dim }, (_, i) => {
            const x = i % dim;
            const y = Math.floor(i / dim);
            const isHole = puzzle.holeSet.has(`${x},${y}`);
            return (
              <rect
                key={i}
                x={4 + x * 20 + 1}
                y={4 + y * 20 + 1}
                width={18}
                height={18}
                rx={3}
                fill={isHole ? 'transparent' : 'var(--border-strong)'}
                stroke={isHole ? puzzle.color : 'var(--border-subtle)'}
                strokeWidth={isHole ? 1.8 : 1}
                strokeDasharray={isHole ? '3 2' : undefined}
              />
            );
          })}
        </svg>
      </div>

      <div className="choice-grid cols-2">
        {puzzle.options.map((opt, idx) => {
          let cls = 'choice-btn shape-choice';
          if (done) {
            if (opt.isCorrect) cls += ' is-correct';
            else if (picked === idx) cls += ' is-wrong';
          }
          return (
            <button
              key={idx}
              type="button"
              className={cls}
              disabled={done}
              onClick={() => handlePick(idx)}
            >
              <ShapeSvg cells={opt.cells} color={puzzle.color} size={74} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
