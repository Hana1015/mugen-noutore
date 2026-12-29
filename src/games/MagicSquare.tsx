import { useEffect, useMemo, useRef, useState } from 'react';
import { createRng, pickOne, randInt, shuffle } from '../engine/random';
import { sound } from '../engine/sound';
import type { GameProps } from '../types/game';

const BASE_3X3 = [
  [2, 7, 6],
  [9, 5, 1],
  [4, 3, 8],
];

// Albrecht Dürer's 4x4 Magic Square (every row, col, diagonal sums to 34)
const BASE_4X4 = [
  [16, 3, 2, 13],
  [5, 10, 11, 8],
  [9, 6, 7, 12],
  [4, 15, 14, 1],
];

// Siamese 5x5 Magic Square (every row, col, diagonal sums to 65)
const BASE_5X5 = [
  [17, 24, 1, 8, 15],
  [23, 5, 7, 14, 16],
  [4, 6, 13, 20, 22],
  [10, 12, 19, 21, 3],
  [11, 18, 25, 2, 9],
];

function rotateMatrix(grid: number[][]): number[][] {
  const n = grid.length;
  return Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => grid[n - 1 - c][r])
  );
}

function transformSquare(seed: number, level: number, variant: string) {
  const rng = createRng(seed);
  // Scales board dimensions with level: Lv1-3 = 3x3, Lv4-7 = 4x4, Lv8+ = 5x5
  const size = level <= 3 ? 3 : level <= 7 ? 4 : 5;
  let grid = (size === 3 ? BASE_3X3 : size === 4 ? BASE_4X4 : BASE_5X5).map((r) => [...r]);

  const rotations = randInt(rng, 0, 3);
  for (let r = 0; r < rotations; r++) grid = rotateMatrix(grid);
  if (rng() < 0.5) grid = grid.map((row) => [...row].reverse());

  const isExt = variant === 'extended';
  const mult = isExt ? randInt(rng, 2, 2 + Math.floor(level / 2)) : level >= 6 ? randInt(rng, 1, 2) : 1;
  const shift = isExt ? randInt(rng, 2, 4 + level * 3) : level <= 2 ? 0 : randInt(rng, 0, level * 2);
  const flat = grid.flat().map((v) => v * mult + shift);
  const magicSum = flat.slice(0, size).reduce((a, b) => a + b, 0);

  // Pick missing cells ensuring each missing cell is cleanly deducible (at most 1-2 per row)
  const missingCount =
    size === 3
      ? Math.min(3, level)
      : size === 4
        ? Math.min(6, level - 1)
        : Math.min(8, level - 3);
  const allIndices = shuffle(
    rng,
    Array.from({ length: size * size }, (_, i) => i)
  );
  const rowCounts = new Array<number>(size).fill(0);
  const missingIndices: number[] = [];
  for (const idx of allIndices) {
    if (missingIndices.length >= missingCount) break;
    const r = Math.floor(idx / size);
    if (rowCounts[r] < (size === 3 ? 2 : 2)) {
      rowCounts[r]++;
      missingIndices.push(idx);
    }
  }
  missingIndices.sort((a, b) => a - b);

  const missingValues = missingIndices.map((idx) => flat[idx]);
  const optionSet = new Set<number>(missingValues);
  while (optionSet.size < Math.min(10, Math.max(5, missingCount + 3))) {
    const base = pickOne(rng, missingValues);
    const step = Math.max(1, mult);
    const cand = base + pickOne(rng, [-3, -2, -1, 1, 2, 3]) * step;
    if (cand > 0) optionSet.add(cand);
  }

  return {
    size,
    solution: flat,
    magicSum,
    missingIndices,
    options: shuffle(rng, Array.from(optionSet)),
  };
}

export function MagicSquare({ seed, level, variant = 'classic', isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => transformSquare(seed, level, variant), [seed, level, variant]);
  const [filled, setFilled] = useState<Record<number, number>>({});
  const [activeCell, setActiveCell] = useState<number>(puzzle.missingIndices[0]);
  const [done, setDone] = useState(false);
  const [status, setStatus] = useState<'playing' | 'correct' | 'wrong'>('playing');
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handleChooseNumber = (num: number) => {
    if (done) return;
    sound.tap();
    const nextFilled = { ...filled, [activeCell]: num };
    setFilled(nextFilled);

    const nextEmpty = puzzle.missingIndices.find((idx) => nextFilled[idx] === undefined);
    if (nextEmpty !== undefined) {
      setActiveCell(nextEmpty);
      return;
    }

    const allCorrect = puzzle.missingIndices.every(
      (idx) => nextFilled[idx] === puzzle.solution[idx]
    );
    setDone(true);
    setStatus(allCorrect ? 'correct' : 'wrong');
    if (allCorrect) sound.correct();
    else sound.wrong();

    const timeMs = Math.max(300, Date.now() - startRef.current);
    onComplete({
      correct: allCorrect,
      score: allCorrect ? 95 + level * 12 : 20,
      timeMs,
      detail: `${puzzle.size}×${puzzle.size} 魔法和 = ${puzzle.magicSum}`,
    });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">
        {puzzle.size}×{puzzle.size} 縦・横・斜めの和 ＝ <strong className="mono">{puzzle.magicSum}</strong>
      </div>

      <div
        className={`magic-grid size-${puzzle.size}`}
        style={{ gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr))` }}
      >
        {puzzle.solution.map((val, idx) => {
          const isMissing = puzzle.missingIndices.includes(idx);
          const userVal = filled[idx];
          let cls = 'magic-cell mono';
          if (isMissing) cls += ' is-editable';
          if (isMissing && activeCell === idx && !done) cls += ' is-selected';
          if (done && isMissing) {
            cls += userVal === val ? ' is-correct' : ' is-wrong';
          }
          return (
            <button
              key={idx}
              type="button"
              className={cls}
              disabled={!isMissing || done}
              onClick={() => setActiveCell(idx)}
            >
              {isMissing ? (userVal ?? '?') : val}
              {done && isMissing && userVal !== val && (
                <span className="cell-truth">{val}</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="number-tray">
        {puzzle.options.map((opt) => (
          <button
            key={opt}
            type="button"
            className={`tray-btn mono ${status !== 'playing' ? 'is-muted' : ''}`}
            disabled={done}
            onClick={() => handleChooseNumber(opt)}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}
