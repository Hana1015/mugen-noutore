import { useEffect, useMemo, useRef, useState } from 'react';
import { createRng, shuffle } from '../engine/random';
import { sound } from '../engine/sound';
import type { GameProps } from '../types/game';

function toggleAt(board: boolean[], size: number, idx: number, mode: string): boolean[] {
  const next = [...board];
  const r = Math.floor(idx / size);
  const c = idx % size;
  if (mode === 'rowcol') {
    for (let i = 0; i < size; i++) {
      next[r * size + i] = !next[r * size + i];
      if (i !== r) next[i * size + c] = !next[i * size + c];
    }
    return next;
  }
  const coords =
    mode === 'cross-x'
      ? [
          [r, c],
          [r - 1, c - 1],
          [r - 1, c + 1],
          [r + 1, c - 1],
          [r + 1, c + 1],
        ]
      : [
          [r, c],
          [r - 1, c],
          [r + 1, c],
          [r, c - 1],
          [r, c + 1],
        ];
  for (const [nr, nc] of coords) {
    if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
      const ni = nr * size + nc;
      next[ni] = !next[ni];
    }
  }
  return next;
}

export function LightsOut({
  seed,
  level,
  variant = 'plus',
  isActive,
  onComplete,
}: GameProps) {
  const size = level <= 3 ? 3 : level <= 6 ? 4 : level <= 9 ? 5 : level <= 12 ? 6 : 7;
  const parMoves = Math.min(size * size - 2, 2 + Math.floor(level * 0.8));

  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    let board = Array<boolean>(size * size).fill(false);
    const indices = shuffle(
      rng,
      Array.from({ length: size * size }, (_, i) => i)
    ).slice(0, parMoves);
    for (const idx of indices) {
      board = toggleAt(board, size, idx, variant);
    }
    if (!board.some(Boolean)) {
      board = toggleAt(board, size, 0, variant);
    }
    return { initial: board, solutionMoves: indices };
  }, [seed, size, parMoves, variant]);

  const [board, setBoard] = useState<boolean[]>(puzzle.initial);
  const [moves, setMoves] = useState(0);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handleToggle = (idx: number) => {
    if (done) return;
    const next = toggleAt(board, size, idx, variant);
    const nextMoves = moves + 1;
    setBoard(next);
    setMoves(nextMoves);

    if (next.every((v) => !v)) {
      setDone(true);
      sound.correct();
      const timeMs = Math.max(400, Date.now() - startRef.current);
      const bonus = nextMoves <= parMoves ? 30 : 0;
      onComplete({
        correct: true,
        score: 95 + level * 10 + bonus,
        timeMs,
        detail: `${nextMoves}手で全消灯（最短目安 ${parMoves}手）`,
      });
    } else {
      sound.tap();
    }
  };

  const handleReset = () => {
    if (done) return;
    sound.tap();
    setBoard(puzzle.initial);
    setMoves(0);
  };

  const litCount = board.filter(Boolean).length;

  return (
    <div className="game-stage">
      <div className="pill-banner">
        {variant === 'rowcol' ? '全行全列反転' : variant === 'cross-x' ? '斜めX字反転' : '十字反転'} ／ 点灯残り{' '}
        <strong className="mono">{litCount}</strong> ／ 手数{' '}
        <strong className="mono">{moves}</strong>（目安 {parMoves}手）
      </div>

      <div
        className="lights-grid"
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      >
        {board.map((isOn, idx) => (
          <button
            key={idx}
            type="button"
            className={`light-cell ${isOn ? 'is-on' : ''}`}
            disabled={done}
            onClick={() => handleToggle(idx)}
            aria-label={`ライト ${idx + 1} ${isOn ? '点灯' : '消灯'}`}
          />
        ))}
      </div>

      <div className="inline-actions">
        <button
          type="button"
          className="mini-ghost-btn"
          disabled={done || moves === 0}
          onClick={handleReset}
        >
          最初に戻す
        </button>
      </div>
    </div>
  );
}
