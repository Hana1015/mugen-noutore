import { useEffect, useMemo, useRef, useState } from 'react';
import { createRng, pickOne, randInt, shuffle } from '../engine/random';
import { sound } from '../engine/sound';
import type { GameProps } from '../types/game';

interface RavenCell {
  shape: 0 | 1 | 2; // circle, square, triangle
  fill: 0 | 1 | 2; // outline, half/dot, solid
  rot: number; // 0, 90, 180, 270
  dots: number; // 1..3
}

function RavenGlyph({ cell, size = 44 }: { cell: RavenCell; size?: number }) {
  const stroke = 'currentColor';
  const fill = cell.fill === 2 ? 'currentColor' : 'none';
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <g transform={`rotate(${cell.rot} 24 24)`}>
        {cell.shape === 0 && (
          <circle cx="24" cy="24" r="15" fill={fill} stroke={stroke} strokeWidth="2.4" />
        )}
        {cell.shape === 1 && (
          <rect x="10" y="10" width="28" height="28" rx="3" fill={fill} stroke={stroke} strokeWidth="2.4" />
        )}
        {cell.shape === 2 && (
          <polygon points="24,8 40,37 8,37" fill={fill} stroke={stroke} strokeWidth="2.4" strokeLinejoin="round" />
        )}
        {cell.fill === 1 && (
          <line x1="12" y1="24" x2="36" y2="24" stroke={stroke} strokeWidth="2.2" />
        )}
      </g>
      {Array.from({ length: cell.dots }, (_, i) => {
        const cx = 24 + (i - (cell.dots - 1) / 2) * 8;
        return (
          <circle
            key={i}
            cx={cx}
            cy={43}
            r="2.2"
            fill="currentColor"
          />
        );
      })}
    </svg>
  );
}

export function SequenceLogic({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const shapeShift = rng() < 0.5 ? 1 : 2;
    const fillShift = level >= 3 ? (rng() < 0.5 ? 1 : 2) : 0;
    const rotStep = level >= 4 ? 90 : 0;
    const dotRule = level >= 2;
    const s0 = randInt(rng, 0, 2);
    const f0 = randInt(rng, 0, 2);
    const r0 = pickOne(rng, [0, 90, 180, 270]);

    const grid: RavenCell[] = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        grid.push({
          shape: ((s0 + c + r * shapeShift) % 3) as 0 | 1 | 2,
          fill: ((f0 + r + c * fillShift) % 3) as 0 | 1 | 2,
          rot: (r0 + (c + r) * rotStep) % 360,
          dots: dotRule ? ((c + r) % 3) + 1 : 1,
        });
      }
    }

    const answer = grid[8];
    const keyOf = (x: RavenCell) => `${x.shape}-${x.fill}-${x.rot}-${x.dots}`;
    const seen = new Set<string>([keyOf(answer)]);
    const opts: RavenCell[] = [answer];
    let guard = 0;
    while (opts.length < 4 && guard < 80) {
      guard++;
      const cand: RavenCell = {
        shape: (rng() < 0.5 ? randInt(rng, 0, 2) : answer.shape) as 0 | 1 | 2,
        fill: (rng() < 0.5 ? randInt(rng, 0, 2) : answer.fill) as 0 | 1 | 2,
        rot: rotStep ? pickOne(rng, [0, 90, 180, 270]) : answer.rot,
        dots: dotRule ? randInt(rng, 1, 3) : 1,
      };
      const k = keyOf(cand);
      if (!seen.has(k)) {
        seen.add(k);
        opts.push(cand);
      }
    }
    return {
      grid,
      answerKey: keyOf(answer),
      choices: shuffle(rng, opts).map((c) => ({ cell: c, key: keyOf(c) })),
    };
  }, [seed, level]);

  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handlePick = (key: string) => {
    if (done) return;
    setPicked(key);
    setDone(true);
    const ok = key === puzzle.answerKey;
    if (ok) sound.correct();
    else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 105 + level * 12 : 20,
      timeMs: Math.max(400, Date.now() - startRef.current),
      detail: '形・塗り・ドット数の行/列法則',
    });
  };

  return (
    <div className="game-stage">
      <div className="raven-grid">
        {puzzle.grid.map((cell, i) => (
          <div key={i} className={`raven-cell ${i === 8 ? 'is-question' : ''}`}>
            {i === 8 && !done ? (
              <span className="mono">?</span>
            ) : (
              <RavenGlyph cell={cell} size={42} />
            )}
          </div>
        ))}
      </div>

      <div className="choice-grid cols-2">
        {puzzle.choices.map((opt) => {
          let cls = 'choice-btn shape-choice';
          if (done) {
            if (opt.key === puzzle.answerKey) cls += ' is-correct';
            else if (picked === opt.key) cls += ' is-wrong';
          }
          return (
            <button
              key={opt.key}
              type="button"
              className={cls}
              disabled={done}
              onClick={() => handlePick(opt.key)}
            >
              <RavenGlyph cell={opt.cell} size={46} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
