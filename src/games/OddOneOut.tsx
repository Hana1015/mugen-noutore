import { useEffect, useMemo, useRef, useState } from 'react';
import { createRng, pickOne, randInt } from '../engine/random';
import { sound } from '../engine/sound';
import type { GameProps } from '../types/game';

const ARROW_DIRS = ['↑', '→', '↓', '←', '↗', '↘', '↙', '↖'];
const DIGIT_PAIRS: [string, string][] = [
  ['8', '9'], ['6', '9'], ['3', '8'], ['5', '6'], ['0', '8'], ['1', '7'], ['2', '5'], ['4', '9'],
];

function GeoTile({
  kind,
  rot,
  isOutlier,
}: {
  kind: number;
  rot: number;
  isOutlier: boolean;
}) {
  const angle = isOutlier ? (rot + 90) % 360 : rot;
  return (
    <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
      <g transform={`rotate(${angle} 16 16)`}>
        {kind === 0 && (
          <>
            <circle cx="16" cy="16" r="10" fill="none" stroke="currentColor" strokeWidth="2.4" />
            <line x1="16" y1="6" x2="16" y2="16" stroke="currentColor" strokeWidth="2.4" />
            {!isOutlier && <circle cx="16" cy="21" r="2.2" fill="currentColor" />}
          </>
        )}
        {kind === 1 && (
          <>
            <rect x="6" y="6" width="20" height="20" rx="3" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <path d="M6 16 L16 6 L26 16" fill="none" stroke="currentColor" strokeWidth="2.2" />
          </>
        )}
        {kind === 2 && (
          <>
            <polygon points="16,5 27,25 5,25" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <circle cx="16" cy="18" r="2.5" fill="currentColor" />
          </>
        )}
        {kind === 3 && (
          <>
            <path d="M8 8 H24 V24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="12" cy="20" r="3" fill="currentColor" />
          </>
        )}
      </g>
    </svg>
  );
}

const DOT_LAYOUTS: Record<number, [number, number][]> = {
  2: [[10, 10], [22, 22]],
  3: [[9, 9], [16, 16], [23, 23]],
  4: [[10, 10], [22, 10], [10, 22], [22, 22]],
  5: [[9, 9], [23, 9], [16, 16], [9, 23], [23, 23]],
  6: [[10, 8], [22, 8], [10, 16], [22, 16], [10, 24], [22, 24]],
};

function DotTile({ count }: { count: number }) {
  const pts = DOT_LAYOUTS[count] ?? DOT_LAYOUTS[4];
  return (
    <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
      {pts.map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="2.6" fill="currentColor" />
      ))}
    </svg>
  );
}

export function OddOneOut({
  seed,
  level,
  variant = 'geometric-svg',
  isActive,
  onComplete,
}: GameProps) {
  // Scales rows and columns continuously as level rises (4x4 -> 8x8)
  const cols = Math.min(8, 4 + Math.floor((level - 1) / 2));
  const rows = Math.min(8, 4 + Math.floor(level / 2));
  const total = cols * rows;

  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const outlierIdx = randInt(rng, 0, total - 1);

    if (variant === 'color-shade') {
      const hue = randInt(rng, 0, 359);
      const sat = randInt(rng, 48, 78);
      const baseL = randInt(rng, 40, 56);
      const delta = Math.max(2.5, Math.round((20 - level * 1.45) * 10) / 10);
      const sign = rng() < 0.5 ? 1 : -1;
      return {
        mode: 'color' as const,
        outlierIdx,
        normalColor: `hsl(${hue} ${sat}% ${baseL}%)`,
        outlierColor: `hsl(${hue} ${sat}% ${Math.max(15, Math.min(85, baseL + sign * delta))}%)`,
        delta,
      };
    }

    if (variant === 'arrow-dir') {
      const normal = pickOne(rng, ARROW_DIRS);
      const outlier = pickOne(rng, ARROW_DIRS.filter((a) => a !== normal));
      return { mode: 'text' as const, outlierIdx, normal, outlier, label: '向きが違う矢印' };
    }

    if (variant === 'number-diff') {
      // Multi-digit at higher levels for infinite scaling!
      if (level >= 4) {
        const len = Math.min(4, 2 + Math.floor((level - 3) / 3));
        const baseDigits = Array.from({ length: len }, () => randInt(rng, 1, 9));
        const outDigits = [...baseDigits];
        const pos = randInt(rng, 0, len - 1);
        outDigits[pos] = ((outDigits[pos] % 9) + 1);
        return {
          mode: 'text' as const,
          outlierIdx,
          normal: baseDigits.join(''),
          outlier: outDigits.join(''),
          label: '1つだけ違う数字',
        };
      }
      const [a, b] = pickOne(rng, DIGIT_PAIRS);
      const swap = rng() < 0.5;
      return {
        mode: 'text' as const,
        outlierIdx,
        normal: swap ? b : a,
        outlier: swap ? a : b,
        label: '1つだけ違う数字',
      };
    }

    if (variant === 'dot-count') {
      const normalCount = randInt(rng, 3, 5);
      const outlierCount = rng() < 0.5 ? normalCount + 1 : normalCount - 1;
      return { mode: 'dots' as const, outlierIdx, normalCount, outlierCount };
    }

    if (variant === 'size-diff') {
      const baseR = 9;
      const diff = Math.max(1.1, Math.round((3.4 - level * 0.22) * 10) / 10);
      const larger = rng() < 0.5;
      return {
        mode: 'size' as const,
        outlierIdx,
        normalR: baseR,
        outlierR: larger ? baseR + diff : Math.max(4, baseR - diff),
        larger,
      };
    }

    const kind = randInt(rng, 0, 3);
    const rot = pickOne(rng, [0, 90, 180, 270]);
    return { mode: 'geo' as const, outlierIdx, kind, rot };
  }, [seed, total, variant, level]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handleTap = (idx: number) => {
    if (done) return;
    setPicked(idx);
    setDone(true);
    const ok = idx === puzzle.outlierIdx;
    if (ok) sound.correct();
    else sound.wrong();

    const timeMs = Math.max(300, Date.now() - startRef.current);
    const detail =
      puzzle.mode === 'text'
        ? `「${puzzle.normal}」の中に1つだけ「${puzzle.outlier}」`
        : puzzle.mode === 'color'
          ? `明度差 ${puzzle.delta}%（${cols}×${rows}）`
          : puzzle.mode === 'dots'
            ? `${puzzle.normalCount}個の中に1つだけ${puzzle.outlierCount}個`
            : puzzle.mode === 'size'
              ? `1つだけ${puzzle.larger ? '大きい' : '小さい'}円（${cols}×${rows}）`
              : `${cols}×${rows}から異常図形を特定`;

    onComplete({
      correct: ok,
      score: ok ? 100 : 0,
      timeMs,
      detail,
    });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">
        {done
          ? '正解の位置を表示中'
          : puzzle.mode === 'color'
            ? `${cols}×${rows}の中に1つだけ色が違うマスがあります`
            : puzzle.mode === 'dots'
              ? `${cols}×${rows}の中に1つだけドット数が違うマスがあります`
              : puzzle.mode === 'size'
                ? `${cols}×${rows}の中に1つだけ大きさが違う円があります`
                : puzzle.mode === 'text'
                  ? `${cols}×${rows}の中に1つだけ違う記号があります`
                  : `${cols}×${rows}の中に1つだけ向き・形が違う図形があります`}
      </div>

      <div
        className="odd-grid"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: total }, (_, idx) => {
          const isTarget = idx === puzzle.outlierIdx;
          let cls = 'odd-cell mono';
          if (puzzle.mode === 'color') cls += ' is-color-tile';
          if (done) {
            if (isTarget) cls += ' is-correct';
            else if (picked === idx) cls += ' is-wrong';
          }
          return (
            <button
              key={idx}
              type="button"
              className={cls}
              style={
                puzzle.mode === 'color'
                  ? { backgroundColor: isTarget ? puzzle.outlierColor : puzzle.normalColor }
                  : undefined
              }
              disabled={done}
              onClick={() => handleTap(idx)}
            >
              {puzzle.mode === 'text'
                ? isTarget
                  ? puzzle.outlier
                  : puzzle.normal
                : puzzle.mode === 'dots'
                  ? <DotTile count={isTarget ? puzzle.outlierCount : puzzle.normalCount} />
                  : puzzle.mode === 'size'
                    ? (
                      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
                        <circle
                          cx="14"
                          cy="14"
                          r={isTarget ? puzzle.outlierR : puzzle.normalR}
                          fill="currentColor"
                        />
                      </svg>
                    )
                    : puzzle.mode === 'geo'
                      ? <GeoTile kind={puzzle.kind} rot={puzzle.rot} isOutlier={isTarget} />
                      : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
}
