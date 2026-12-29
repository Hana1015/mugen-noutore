import { useEffect, useMemo, useRef, useState } from 'react';
import { createRng, pickOne, randInt, shuffle } from '../engine/random';
import { sound } from '../engine/sound';
import type { GameProps } from '../types/game';

interface DieState {
  top: number;
  bottom: number;
  front: number;
  back: number;
  left: number;
  right: number;
}

type RollDir = 'right' | 'left' | 'down' | 'up';

const DIR_LABEL: Record<RollDir, { arrow: string; text: string }> = {
  right: { arrow: '→', text: '右へ' },
  left: { arrow: '←', text: '左へ' },
  down: { arrow: '↓', text: '手前へ' },
  up: { arrow: '↑', text: '奥へ' },
};

function rollDie(d: DieState, dir: RollDir): DieState {
  if (dir === 'right') {
    return { ...d, top: d.left, right: d.top, bottom: d.right, left: d.bottom };
  }
  if (dir === 'left') {
    return { ...d, top: d.right, left: d.top, bottom: d.left, right: d.bottom };
  }
  if (dir === 'down') {
    return { ...d, top: d.back, front: d.top, bottom: d.front, back: d.bottom };
  }
  return { ...d, top: d.front, back: d.top, bottom: d.back, front: d.bottom };
}

const PIP_POSITIONS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

function DieFaceMini({ value, size = 36 }: { value: number; size?: number }) {
  const pips = PIP_POSITIONS[value] ?? [];
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <rect
        x="6"
        y="6"
        width="88"
        height="88"
        rx="18"
        fill="currentColor"
        opacity="0.1"
        stroke="currentColor"
        strokeWidth="4"
      />
      {pips.map(([cx, cy], i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r={value === 1 ? 13 : 9}
          fill={value === 1 ? '#ef4444' : 'currentColor'}
        />
      ))}
    </svg>
  );
}

function IsometricDie3D({ die, caption }: { die: DieState; caption: string }) {
  // Isometric cube vertices around center (110, 96): dx=54, dy=31, h=62
  // Top: (110,34)-(164,65)-(110,96)-(56,65)
  // Front-left: (56,65)-(110,96)-(110,158)-(56,127)
  // Right-front: (110,96)-(164,65)-(164,127)-(110,158)
  const renderPips = (value: number, matrix: string) => {
    const pips = PIP_POSITIONS[value] ?? [];
    return (
      <g transform={`matrix(${matrix})`}>
        {pips.map(([cx, cy], i) => (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={value === 1 ? 13.5 : 9.2}
            fill={value === 1 ? '#ef4444' : '#18181b'}
          />
        ))}
      </g>
    );
  };

  return (
    <div className="iso-die-graphic-wrap">
      <div className="iso-die-caption">{caption}</div>
      <svg
        className="iso-die-svg"
        viewBox="0 0 220 182"
        role="img"
        aria-label={`サイコロ 上:${die.top} 手前:${die.front} 右:${die.right}`}
      >
        {/* Ground shadow */}
        <polygon
          points="110,172 168,139 110,106 52,139"
          fill="#000000"
          opacity="0.18"
        />

        {/* Top face */}
        <polygon
          points="110,34 164,65 110,96 56,65"
          fill="#fafafa"
          stroke="#27272a"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {renderPips(die.top, '0.54,0.31,-0.54,0.31,110,34')}

        {/* Front-left face (手前) */}
        <polygon
          points="56,65 110,96 110,158 56,127"
          fill="#e4e4e7"
          stroke="#27272a"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {renderPips(die.front, '0.54,0.31,0,0.62,56,65')}

        {/* Right-front face (右) */}
        <polygon
          points="110,96 164,65 164,127 110,158"
          fill="#d4d4d8"
          stroke="#27272a"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {renderPips(die.right, '0.54,-0.31,0,0.62,110,96')}

        {/* Subtle inner bevel highlight */}
        <polyline
          points="56,65 110,96 164,65"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.2"
          opacity="0.65"
        />
        <line
          x1="110"
          y1="96"
          x2="110"
          y2="158"
          stroke="#ffffff"
          strokeWidth="1.1"
          opacity="0.45"
        />

        {/* Crisp orientation cues */}
        <text x="110" y="21" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-secondary)">
          上 ({die.top})
        </text>
        <text x="34" y="138" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-secondary)">
          手前 ↓
        </text>
        <text x="188" y="138" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-secondary)">
          右 →
        </text>
      </svg>
      <div className="die-sub-hint mono">向かい合う面の和 = 7</div>
    </div>
  );
}

// 4 classic cube net templates (each cell has [col, row] and opposite pair id 0..2)
interface NetTemplate {
  cells: { c: number; r: number; pair: number }[];
}

const NET_TEMPLATES: NetTemplate[] = [
  // Classic cross (1-4-1)
  {
    cells: [
      { c: 1, r: 0, pair: 0 },
      { c: 0, r: 1, pair: 1 },
      { c: 1, r: 1, pair: 2 },
      { c: 2, r: 1, pair: 1 },
      { c: 3, r: 1, pair: 2 },
      { c: 1, r: 2, pair: 0 },
    ],
  },
  // Offset 1-4-1
  {
    cells: [
      { c: 0, r: 0, pair: 0 },
      { c: 0, r: 1, pair: 1 },
      { c: 1, r: 1, pair: 2 },
      { c: 2, r: 1, pair: 1 },
      { c: 3, r: 1, pair: 2 },
      { c: 2, r: 2, pair: 0 },
    ],
  },
  // 2-3-1 stair
  {
    cells: [
      { c: 0, r: 0, pair: 0 },
      { c: 1, r: 0, pair: 1 },
      { c: 1, r: 1, pair: 2 },
      { c: 2, r: 1, pair: 0 },
      { c: 3, r: 1, pair: 2 },
      { c: 2, r: 2, pair: 1 },
    ],
  },
  // 2-2-2 staircase
  {
    cells: [
      { c: 0, r: 0, pair: 0 },
      { c: 1, r: 0, pair: 1 },
      { c: 1, r: 1, pair: 2 },
      { c: 2, r: 1, pair: 0 },
      { c: 2, r: 2, pair: 1 },
      { c: 3, r: 2, pair: 2 },
    ],
  },
];

function CubeNetPuzzle({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const maxTemplate = level <= 2 ? 2 : NET_TEMPLATES.length;
    const tpl = NET_TEMPLATES[randInt(rng, 0, maxTemplate - 1)];
    const mirror = rng() < 0.5;
    const flipY = rng() < 0.5;
    const faceVals = shuffle(rng, [1, 2, 3, 4, 5, 6]);

    // Assign each cell a unique face value 1..6
    const cells = tpl.cells.map((cell, idx) => ({
      c: mirror ? 3 - cell.c : cell.c,
      r: flipY ? 2 - cell.r : cell.r,
      pair: cell.pair,
      val: faceVals[idx],
    }));

    const targetIdx = randInt(rng, 0, cells.length - 1);
    const targetCell = cells[targetIdx];
    const oppCell = cells.find((c, i) => i !== targetIdx && c.pair === targetCell.pair)!;

    return { cells, targetVal: targetCell.val, answer: oppCell.val };
  }, [seed, level]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handlePick = (face: number) => {
    if (done) return;
    setPicked(face);
    setDone(true);
    const ok = face === puzzle.answer;
    if (ok) sound.correct();
    else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 105 + level * 12 : 20,
      timeMs: Math.max(400, Date.now() - startRef.current),
      detail: `「${puzzle.targetVal}」の向かいは「${puzzle.answer}」`,
    });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">
        色つき面（<strong className="mono">{puzzle.targetVal}</strong>）の向かいになる面は？
      </div>

      <svg className="cube-net-svg" viewBox="0 0 212 162" role="img" aria-label="立方体の展開図">
        {puzzle.cells.map((cell, i) => {
          const x = 10 + cell.c * 48;
          const y = 10 + cell.r * 48;
          const isTarget = cell.val === puzzle.targetVal;
          const isAnsReveal = done && cell.val === puzzle.answer;
          const pips = PIP_POSITIONS[cell.val] ?? [];
          return (
            <g key={i} transform={`translate(${x}, ${y})`}>
              <rect
                x="1"
                y="1"
                width="44"
                height="44"
                rx="6"
                fill={
                  isTarget
                    ? '#f59e0b'
                    : isAnsReveal
                      ? 'var(--win-soft)'
                      : '#f4f4f5'
                }
                stroke={isAnsReveal ? 'var(--win)' : '#27272a'}
                strokeWidth={isTarget || isAnsReveal ? 2.4 : 1.6}
              />
              {pips.map(([cx, cy], pIdx) => (
                <circle
                  key={pIdx}
                  cx={cx * 0.44 + 1}
                  cy={cy * 0.44 + 1}
                  r={cell.val === 1 ? 5.6 : 3.8}
                  fill={cell.val === 1 && !isTarget ? '#ef4444' : '#18181b'}
                />
              ))}
            </g>
          );
        })}
      </svg>

      <div className="choice-grid cols-3">
        {[1, 2, 3, 4, 5, 6].map((n) => {
          let cls = 'choice-btn die-choice';
          if (done) {
            if (n === puzzle.answer) cls += ' is-correct';
            else if (picked === n) cls += ' is-wrong';
          }
          return (
            <button
              key={n}
              type="button"
              className={cls}
              disabled={done || n === puzzle.targetVal}
              onClick={() => handlePick(n)}
            >
              <DieFaceMini value={n} size={32} />
              <span className="mono">{n}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CubeRolling(props: GameProps) {
  const { seed, level, variant = 'roll', isActive, onComplete } = props;

  if (variant === 'cube-net') {
    return <CubeNetPuzzle {...props} />;
  }

  return (
    <CubeRollCore
      seed={seed}
      level={level}
      isReverse={variant === 'reverse-roll'}
      askBottom={variant === 'bottom'}
      isActive={isActive}
      onComplete={onComplete}
    />
  );
}

function CubeRollCore({
  seed,
  level,
  isReverse,
  askBottom,
  isActive,
  onComplete,
}: {
  seed: number;
  level: number;
  isReverse: boolean;
  askBottom: boolean;
  isActive: boolean;
  onComplete: GameProps['onComplete'];
}) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    let initial: DieState = { top: 1, bottom: 6, front: 2, back: 5, right: 3, left: 4 };
    const allDirs: RollDir[] = ['right', 'left', 'down', 'up'];
    for (let i = 0; i < 8; i++) {
      initial = rollDie(initial, pickOne(rng, allDirs));
    }

    // Infinite level scaling: 2 steps at Lv.1, steadily rising with no ceiling
    const stepsCount = 2 + Math.floor(level / 2);
    const moves: RollDir[] = [];
    let cur = initial;
    for (let i = 0; i < stepsCount; i++) {
      // Avoid immediate back-and-forth cancellation
      const prev = moves[i - 1];
      const opp: Record<RollDir, RollDir> = {
        right: 'left',
        left: 'right',
        down: 'up',
        up: 'down',
      };
      const candidates = prev ? allDirs.filter((d) => d !== opp[prev]) : allDirs;
      const dir = pickOne(rng, candidates);
      moves.push(dir);
      cur = rollDie(cur, dir);
    }

    const askFace: 'top' | 'bottom' | 'front' | 'right' = askBottom
      ? 'bottom'
      : !isReverse && level >= 7 && rng() < 0.35
        ? pickOne(rng, ['front', 'right'])
        : 'top';

    return {
      shownDie: isReverse ? cur : initial,
      moves,
      askFace,
      answer: isReverse ? initial.top : cur[askFace],
    };
  }, [seed, level, isReverse, askBottom]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) {
      startRef.current = Date.now();
    }
  }, [isActive, done]);

  const askLabel = isReverse
    ? '転がす前の「上面」は？'
    : puzzle.askFace === 'bottom'
      ? '転がした後の「底面（下の面）」は？'
      : puzzle.askFace === 'top'
        ? '転がした後の「上面」は？'
        : puzzle.askFace === 'front'
          ? '転がした後の「手前の面」は？'
          : '転がした後の「右の面」は？';

  const handlePick = (face: number) => {
    if (done) return;
    setPicked(face);
    setDone(true);
    const ok = face === puzzle.answer;
    if (ok) sound.correct();
    else sound.wrong();

    const timeMs = Math.max(400, Date.now() - startRef.current);
    onComplete({
      correct: ok,
      score: ok ? 105 + level * 12 : 20,
      timeMs,
      detail: `答えは「${puzzle.answer}」（${puzzle.moves.length}手）`,
    });
  };

  return (
    <div className="game-stage">
      <div className="cube-scene">
        <IsometricDie3D
          die={puzzle.shownDie}
          caption={isReverse ? '転がした後の姿' : '最初の姿'}
        />

        <div className="roll-steps">
          {puzzle.moves.map((m, i) => (
            <div key={i} className="roll-chip">
              <span className="roll-arrow">{DIR_LABEL[m].arrow}</span>
              <span className="roll-text">{DIR_LABEL[m].text}</span>
            </div>
          ))}
        </div>

        <div className="pill-banner">{askLabel}</div>
      </div>

      <div className="choice-grid cols-3">
        {[1, 2, 3, 4, 5, 6].map((n) => {
          let cls = 'choice-btn die-choice';
          if (done) {
            if (n === puzzle.answer) cls += ' is-correct';
            else if (picked === n) cls += ' is-wrong';
          }
          return (
            <button
              key={n}
              type="button"
              className={cls}
              disabled={done}
              onClick={() => handlePick(n)}
            >
              <DieFaceMini value={n} size={34} />
              <span className="mono">{n}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
