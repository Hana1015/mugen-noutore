import { useEffect, useMemo, useRef, useState } from 'react';
import { createRng, pickOne, randInt, shuffle } from '../engine/random';
import { sound } from '../engine/sound';
import type { GameProps } from '../types/game';

export function LogicClassics(props: GameProps) {
  const { variant = 'slide-8' } = props;
  if (variant === 'nim') return <NimWinning {...props} />;
  if (variant === 'tictactoe-win') return <TicTacToeWin {...props} />;
  if (variant === 'boolean-gate') return <BooleanGate {...props} />;
  if (variant === 'balance-scale') return <BalanceScale {...props} />;
  if (variant === 'knights-knaves') return <KnightsKnaves {...props} />;
  if (variant === 'euler-path') return <EulerPath {...props} />;
  return <Slide8Puzzle {...props} />;
}

function Slide8Puzzle({ seed, level, isActive, onComplete }: GameProps) {
  // Scales grid: 3x3 (8-puzzle) -> 4x4 (15-puzzle) -> 5x5 (24-puzzle)
  const size = level <= 3 ? 3 : level <= 7 ? 4 : 5;
  const total = size * size;
  const solved = useMemo(
    () => Array.from({ length: total }, (_, i) => (i === total - 1 ? 0 : i + 1)),
    [total]
  );
  const scrambleSteps = Math.min(28, 3 + level * 2);

  const initial = useMemo(() => {
    const rng = createRng(seed);
    const board = [...solved];
    let blank = total - 1;
    let prevBlank = -1;
    for (let s = 0; s < scrambleSteps; s++) {
      const r = Math.floor(blank / size);
      const c = blank % size;
      const neighbors: number[] = [];
      if (r > 0) neighbors.push(blank - size);
      if (r < size - 1) neighbors.push(blank + size);
      if (c > 0) neighbors.push(blank - 1);
      if (c < size - 1) neighbors.push(blank + 1);
      const valid = neighbors.filter((n) => n !== prevBlank);
      const next = pickOne(rng, valid);
      board[blank] = board[next];
      board[next] = 0;
      prevBlank = blank;
      blank = next;
    }
    return board;
  }, [seed, scrambleSteps, size, total, solved]);

  const [board, setBoard] = useState<number[]>(initial);
  const [moves, setMoves] = useState(0);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handleSlide = (idx: number) => {
    if (done) return;
    const blank = board.indexOf(0);
    const r1 = Math.floor(idx / size);
    const c1 = idx % size;
    const r2 = Math.floor(blank / size);
    const c2 = blank % size;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;

    const next = [...board];
    next[blank] = next[idx];
    next[idx] = 0;
    const nextMoves = moves + 1;
    setBoard(next);
    setMoves(nextMoves);

    if (next.every((v, i) => v === solved[i])) {
      setDone(true);
      sound.correct();
      onComplete({
        correct: true,
        score: 105 + level * 12,
        timeMs: Math.max(400, Date.now() - startRef.current),
        detail: `${size}×${size}（${total - 1}パズル）を${nextMoves}手で整列`,
      });
    } else {
      sound.tap();
    }
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">
        {size}×{size} 手数 <strong className="mono">{moves}</strong>（1〜{total - 1}の順に並べる）
      </div>

      <div
        className={`slide8-grid size-${size}`}
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      >
        {board.map((val, idx) => (
          <button
            key={idx}
            type="button"
            className={`slide8-tile mono ${val === 0 ? 'is-empty' : ''} ${
              val !== 0 && val === idx + 1 ? 'is-home' : ''
            }`}
            disabled={done || val === 0}
            onClick={() => handleSlide(idx)}
          >
            {val === 0 ? '' : val}
          </button>
        ))}
      </div>

      <div className="inline-actions">
        <button
          type="button"
          className="mini-ghost-btn"
          disabled={done || moves === 0}
          onClick={() => {
            sound.tap();
            setBoard(initial);
            setMoves(0);
          }}
        >
          最初に戻す
        </button>
      </div>
    </div>
  );
}

const PILE_NAMES = ['山A', '山B', '山C', '山D', '山E'];

function NimWinning({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const pileCount = level <= 4 ? 3 : level <= 8 ? 4 : 5;
    const maxPile = Math.min(18, 4 + level);
    let piles = Array.from({ length: pileCount }, (_, i) => i + 2);
    let winningMove = { pile: 0, take: 1, label: '山Aから 1個取る' };

    for (let attempt = 0; attempt < 150; attempt++) {
      const p = Array.from({ length: pileCount }, () => randInt(rng, 1, maxPile));
      const nimSum = p.reduce((acc, v) => acc ^ v, 0);
      if (nimSum === 0) continue;
      const winners: { pile: number; take: number }[] = [];
      for (let i = 0; i < pileCount; i++) {
        const target = p[i] ^ nimSum;
        if (target < p[i]) winners.push({ pile: i, take: p[i] - target });
      }
      if (winners.length > 0) {
        piles = p;
        const w = pickOne(rng, winners);
        winningMove = { ...w, label: `${PILE_NAMES[w.pile]}から ${w.take}個取る` };
        break;
      }
    }

    const opts = new Map<string, boolean>([[winningMove.label, true]]);
    let guard = 0;
    while (opts.size < 4 && guard < 150) {
      guard++;
      const pi = randInt(rng, 0, pileCount - 1);
      const take = randInt(rng, 1, piles[pi]);
      const next = [...piles];
      next[pi] -= take;
      if (next.reduce((acc, v) => acc ^ v, 0) !== 0) {
        opts.set(`${PILE_NAMES[pi]}から ${take}個取る`, false);
      }
    }
    return {
      piles,
      answer: winningMove.label,
      choices: shuffle(rng, Array.from(opts.keys())),
    };
  }, [seed, level]);

  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handlePick = (opt: string) => {
    if (done) return;
    setPicked(opt);
    setDone(true);
    const ok = opt === puzzle.answer;
    if (ok) sound.correct();
    else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 110 + level * 12 : 20,
      timeMs: Math.max(400, Date.now() - startRef.current),
      detail: `必勝手：${puzzle.answer}（ニム和 = 0）`,
    });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">交互に1つの山から好きな数を取り、最後の石を取れば勝ち</div>

      <div className="nim-piles">
        {puzzle.piles.map((count, i) => (
          <div key={i} className="nim-pile-card">
            <div className="nim-pile-name">{PILE_NAMES[i]}</div>
            <div className="nim-stones">
              {Array.from({ length: Math.min(12, count) }, (_, k) => (
                <span key={k} className="nim-stone" />
              ))}
            </div>
            <div className="nim-pile-num mono">{count}個</div>
          </div>
        ))}
      </div>

      <div className="choice-grid cols-2">
        {puzzle.choices.map((c) => {
          let cls = 'choice-btn';
          if (done) {
            if (c === puzzle.answer) cls += ' is-correct';
            else if (picked === c) cls += ' is-wrong';
          }
          return (
            <button
              key={c}
              type="button"
              className={cls}
              style={{ fontSize: 15 }}
              disabled={done}
              onClick={() => handlePick(c)}
            >
              {c}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function buildLines(size: number, winLen: number): number[][] {
  const lines: number[][] = [];
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      for (const [dr, dc] of dirs) {
        const er = r + dr * (winLen - 1);
        const ec = c + dc * (winLen - 1);
        if (er >= 0 && er < size && ec >= 0 && ec < size) {
          lines.push(Array.from({ length: winLen }, (_, k) => (r + dr * k) * size + (c + dc * k)));
        }
      }
    }
  }
  return lines;
}

function hasWinnerLines(b: ('' | 'O' | 'X')[], mark: 'O' | 'X', lines: number[][]) {
  return lines.some((line) => line.every((i) => b[i] === mark));
}

function TicTacToeWin({ seed, level, isActive, onComplete }: GameProps) {
  const size = level <= 3 ? 3 : level <= 6 ? 4 : 5;
  const winLen = size === 3 ? 3 : 4;
  const total = size * size;

  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const lines = buildLines(size, winLen);
    const isWinMode = rng() < 0.55;

    for (let attempt = 0; attempt < 240; attempt++) {
      const b: ('' | 'O' | 'X')[] = Array(total).fill('');
      const targetLine = pickOne(rng, lines);
      const emptySlot = pickOne(rng, targetLine);
      const activeMark: 'O' | 'X' = isWinMode ? 'O' : 'X';
      const otherMark: 'O' | 'X' = isWinMode ? 'X' : 'O';

      for (const idx of targetLine) {
        if (idx !== emptySlot) b[idx] = activeMark;
      }
      const rest = shuffle(
        rng,
        Array.from({ length: total }, (_, i) => i).filter((i) => !targetLine.includes(i))
      );
      const decoyCount = Math.min(rest.length - 1, Math.floor(total / 2) - 1);
      for (let k = 0; k < decoyCount; k++) {
        b[rest[k]] = k % 2 === 0 ? otherMark : activeMark;
      }

      if (hasWinnerLines(b, 'O', lines) || hasWinnerLines(b, 'X', lines)) continue;
      const winMoves: number[] = [];
      const blockMoves: number[] = [];
      for (let i = 0; i < total; i++) {
        if (b[i] !== '') continue;
        const tO = [...b];
        tO[i] = 'O';
        if (hasWinnerLines(tO, 'O', lines)) winMoves.push(i);
        const tX = [...b];
        tX[i] = 'X';
        if (hasWinnerLines(tX, 'X', lines)) blockMoves.push(i);
      }
      if (isWinMode && winMoves.length === 1) {
        return {
          board: b,
          answer: winMoves[0],
          goal: `${size}×${size}（${winLen}目並べ）— 1手で勝てるマスをタップ`,
        };
      }
      if (!isWinMode && winMoves.length === 0 && blockMoves.length === 1) {
        return {
          board: b,
          answer: blockMoves[0],
          goal: `${size}×${size}（${winLen}目並べ）— ×の勝ちを防ぐ1マスをタップ`,
        };
      }
    }

    const fallback: ('' | 'O' | 'X')[] = Array(total).fill('');
    for (let c = 0; c < winLen - 1; c++) fallback[c] = 'O';
    for (let c = 0; c < winLen - 1; c++) fallback[size + c] = 'X';
    return {
      board: fallback,
      answer: winLen - 1,
      goal: `${size}×${size}（${winLen}目並べ）— 1手で勝てるマスをタップ`,
    };
  }, [seed, size, winLen, total]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handleTap = (idx: number) => {
    if (done || puzzle.board[idx] !== '') return;
    setPicked(idx);
    setDone(true);
    const ok = idx === puzzle.answer;
    if (ok) sound.correct();
    else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 95 + level * 10 : 20,
      timeMs: Math.max(300, Date.now() - startRef.current),
      detail: ok ? '最善の一手' : '正解のマスを表示中',
    });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">{puzzle.goal}</div>

      <div
        className={`ttt-grid size-${size}`}
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      >
        {puzzle.board.map((mark, idx) => {
          let cls = 'ttt-cell mono';
          if (done && idx === puzzle.answer) cls += ' is-correct';
          else if (done && picked === idx) cls += ' is-wrong';
          return (
            <button
              key={idx}
              type="button"
              className={cls}
              disabled={done || mark !== ''}
              onClick={() => handleTap(idx)}
            >
              {mark === 'O' ? '○' : mark === 'X' ? '×' : done && idx === puzzle.answer ? '○' : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type GateOp = 'AND' | 'OR' | 'XOR' | 'NAND';

function evalGate(op: GateOp, a: number, b: number): number {
  if (op === 'AND') return a & b;
  if (op === 'OR') return a | b;
  if (op === 'XOR') return a ^ b;
  return (a & b) ^ 1;
}

function BooleanGate({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const ops: GateOp[] = level <= 3 ? ['AND', 'OR', 'XOR'] : ['AND', 'OR', 'XOR', 'NAND'];
    const a = randInt(rng, 0, 1);
    const b = randInt(rng, 0, 1);
    const c = randInt(rng, 0, 1);
    const d = randInt(rng, 0, 1);
    const g1 = pickOne(rng, ops);
    const g2 = pickOne(rng, ops);
    const g3 = pickOne(rng, ops);
    const mid1 = evalGate(g1, a, b);
    const mid2 = evalGate(g2, c, d);
    const out = evalGate(g3, mid1, mid2);
    return { a, b, c, d, g1, g2, g3, mid1, mid2, out };
  }, [seed, level]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handlePick = (val: number) => {
    if (done) return;
    setPicked(val);
    setDone(true);
    const ok = val === puzzle.out;
    if (ok) sound.correct();
    else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 95 + level * 10 : 20,
      timeMs: Math.max(300, Date.now() - startRef.current),
      detail: `${puzzle.g1}(${puzzle.a},${puzzle.b})=${puzzle.mid1}, ${puzzle.g2}(${puzzle.c},${puzzle.d})=${puzzle.mid2} → ${puzzle.out}`,
    });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">AND(両方1) · OR(どちらか1) · XOR(異なる時1)</div>

      <svg className="gate-svg" viewBox="0 0 280 144" role="img" aria-label="論理ゲート回路">
        {/* Wires */}
        <path d="M32 24 H84 M32 54 H84 M32 90 H84 M32 120 H84" stroke="var(--border-strong)" strokeWidth="2" fill="none" />
        <path d="M138 39 H160 V62 H178 M138 105 H160 V82 H178 M232 72 H256" stroke="var(--border-strong)" strokeWidth="2" fill="none" />

        {/* Inputs */}
        {[
          { y: 24, v: puzzle.a },
          { y: 54, v: puzzle.b },
          { y: 90, v: puzzle.c },
          { y: 120, v: puzzle.d },
        ].map((inp, i) => (
          <g key={i} transform={`translate(18, ${inp.y})`}>
            <circle r="12" fill="var(--surface-elevated)" stroke="var(--border-strong)" strokeWidth="1.5" />
            <text y="4" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--text-primary)">
              {inp.v}
            </text>
          </g>
        ))}

        {/* Gates */}
        {[
          { x: 84, y: 22, op: puzzle.g1 },
          { x: 84, y: 88, op: puzzle.g2 },
          { x: 178, y: 55, op: puzzle.g3 },
        ].map((g, i) => (
          <g key={i} transform={`translate(${g.x}, ${g.y})`}>
            <rect width="54" height="34" rx="8" fill="var(--surface-card)" stroke="var(--text-primary)" strokeWidth="1.6" />
            <text x="27" y="21" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">
              {g.op}
            </text>
          </g>
        ))}

        {/* Output node */}
        <g transform="translate(262, 72)">
          <circle r="14" fill={done ? (picked === puzzle.out ? 'var(--win-soft)' : 'var(--miss-soft)') : 'var(--surface-elevated)'} stroke="var(--text-primary)" strokeWidth="1.6" />
          <text y="4.5" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--text-primary)">
            {done ? puzzle.out : '?'}
          </text>
        </g>
      </svg>

      <div className="choice-grid cols-2">
        {[0, 1].map((v) => {
          let cls = 'choice-btn mono';
          if (done) {
            if (v === puzzle.out) cls += ' is-correct';
            else if (picked === v) cls += ' is-wrong';
          }
          return (
            <button
              key={v}
              type="button"
              className={cls}
              disabled={done}
              onClick={() => handlePick(v)}
            >
              出力 {v}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const BALLS = [
  { id: 'A', color: '#ef4444' },
  { id: 'B', color: '#3b82f6' },
  { id: 'C', color: '#10b981' },
  { id: 'D', color: '#f59e0b' },
  { id: 'E', color: '#a855f7' },
];

function BalanceScale({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const count = Math.min(5, 3 + Math.floor((level - 1) / 3));
    const activeBalls = BALLS.slice(0, count);
    const order = shuffle(rng, activeBalls); // order[0] is heaviest
    // Generate chain comparisons so heaviest is uniquely deducible
    const pairs: [typeof BALLS[0], typeof BALLS[0]][] = [];
    for (let i = 0; i < count - 1; i++) {
      // Heavy on left or right randomly
      pairs.push(rng() < 0.5 ? [order[i], order[i + 1]] : [order[i + 1], order[i]]);
    }
    const weights = Object.fromEntries(order.map((b, i) => [b.id, count - i]));
    return {
      balls: activeBalls,
      scales: shuffle(rng, pairs),
      weights,
      answer: order[0].id,
      orderText: order.map((b) => b.id).join(' > '),
    };
  }, [seed, level]);

  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handlePick = (id: string) => {
    if (done) return;
    setPicked(id);
    setDone(true);
    const ok = id === puzzle.answer;
    if (ok) sound.correct();
    else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 95 + level * 10 : 20,
      timeMs: Math.max(350, Date.now() - startRef.current),
      detail: `重い順：${puzzle.orderText}`,
    });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">下がっている方が重い — 一番重い玉はどれ？</div>

      <div className="scales-row">
        {puzzle.scales.map(([left, right], i) => {
          const leftHeavier = puzzle.weights[left.id] > puzzle.weights[right.id];
          const tilt = leftHeavier ? -11 : 11;
          return (
            <svg key={i} width="124" height="74" viewBox="0 0 124 74" aria-hidden="true">
              <polygon points="62,46 53,66 71,66" fill="var(--border-strong)" />
              <g transform={`rotate(${tilt} 62 46)`}>
                <line x1="18" y1="46" x2="106" y2="46" stroke="var(--text-primary)" strokeWidth="2.5" strokeLinecap="round" />
                <circle cx="28" cy="34" r="11" fill={left.color} />
                <text x="28" y="38" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">
                  {left.id}
                </text>
                <circle cx="96" cy="34" r="11" fill={right.color} />
                <text x="96" y="38" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">
                  {right.id}
                </text>
              </g>
            </svg>
          );
        })}
      </div>

      <div className="choice-grid cols-2">
        {puzzle.balls.map((b) => {
          let cls = 'choice-btn';
          if (done) {
            if (b.id === puzzle.answer) cls += ' is-correct';
            else if (picked === b.id) cls += ' is-wrong';
          }
          return (
            <button
              key={b.id}
              type="button"
              className={cls}
              disabled={done}
              onClick={() => handlePick(b.id)}
            >
              <span className="color-dot" style={{ backgroundColor: b.color }} />
              玉 {b.id}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface KKStatement {
  who: string;
  text: string;
  evalClaim: (honestIdx: number) => boolean;
}

function generateProceduralKK(seed: number, level: number) {
  const rng = createRng(seed);
  // Scales villagers: Lv1-3 = 3 (A-C), Lv4-7 = 4 (A-D), Lv8+ = 5 (A-E)
  const n = level <= 3 ? 3 : level <= 7 ? 4 : 5;
  const names = ['A', 'B', 'C', 'D', 'E'].slice(0, n);

  for (let attempt = 0; attempt < 250; attempt++) {
    const trueHonest = randInt(rng, 0, n - 1);
    const statements: KKStatement[] = [];

    for (let i = 0; i < n; i++) {
      const isSpeakerHonest = i === trueHonest;
      const others = Array.from({ length: n }, (_, k) => k).filter((k) => k !== i);
      const t1 = pickOne(rng, others);
      const t2 = pickOne(rng, others.filter((k) => k !== t1));

      // Build candidate claims and pick one consistent with speaker's truth value!
      const cands: { text: string; evalClaim: (h: number) => boolean }[] = [
        { text: `「${names[t1]}は正直者だ」`, evalClaim: (h) => h === t1 },
        { text: `「${names[t1]}は嘘つきだ」`, evalClaim: (h) => h !== t1 },
        { text: `「${names[t1]}と${names[t2]}はどちらも嘘つきだ」`, evalClaim: (h) => h !== t1 && h !== t2 },
        { text: `「正直者は${names[t1]}か${names[t2]}のどちらかだ」`, evalClaim: (h) => h === t1 || h === t2 },
      ];
      const matching = cands.filter((c) => c.evalClaim(trueHonest) === isSpeakerHonest);
      const chosen = pickOne(rng, matching);
      statements.push({ who: names[i], ...chosen });
    }

    // Verify mathematically that EXACTLY ONE honest assignment satisfies all statements
    const solutions: number[] = [];
    for (let h = 0; h < n; h++) {
      const allConsistent = statements.every((st, idx) => st.evalClaim(h) === (idx === h));
      if (allConsistent) solutions.push(h);
    }
    if (solutions.length === 1 && solutions[0] === trueHonest) {
      return { names, statements, answer: names[trueHonest] };
    }
  }

  // Fallback guaranteed unique 3-villager case
  return {
    names: ['A', 'B', 'C'],
    statements: [
      { who: 'A', text: '「BとCはどちらも嘘つきだ」', evalClaim: (h: number) => h === 0 },
      { who: 'B', text: '「Aは嘘つきだ」', evalClaim: (h: number) => h !== 0 },
      { who: 'C', text: '「Bは正直者だ」', evalClaim: (h: number) => h === 1 },
    ],
    answer: 'A',
  };
}

function KnightsKnaves({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => generateProceduralKK(seed, level), [seed, level]);

  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handlePick = (who: string) => {
    if (done) return;
    setPicked(who);
    setDone(true);
    const ok = who === puzzle.answer;
    if (ok) sound.correct();
    else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 100 : 0,
      timeMs: Math.max(400, Date.now() - startRef.current),
      detail: `正直者は ${puzzle.answer}（残り${puzzle.names.length - 1}人は嘘つき）`,
    });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">
        {puzzle.names.length}人のうち<strong>正直者は1人だけ</strong>（残りは全員嘘つき）
      </div>

      <div className="kk-list">
        {puzzle.statements.map((s) => (
          <div key={s.who} className="kk-row">
            <strong className="mono">{s.who}</strong>
            <span>{s.text}</span>
          </div>
        ))}
      </div>

      <div className={`choice-grid cols-${puzzle.names.length === 3 ? 3 : 2}`}>
        {puzzle.names.map((who) => {
          let cls = 'choice-btn mono';
          if (done) {
            if (who === puzzle.answer) cls += ' is-correct';
            else if (picked === who) cls += ' is-wrong';
          }
          return (
            <button
              key={who}
              type="button"
              className={cls}
              disabled={done}
              onClick={() => handlePick(who)}
            >
              {who}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function EulerPath({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const n = Math.min(9, 5 + Math.floor((level - 1) / 2));
    const pts = Array.from({ length: n }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
      return [Math.round(100 + Math.cos(a) * 62), Math.round(78 + Math.sin(a) * 54)] as const;
    });

    // Start with a connected ring so graph is always connected, then add random chords
    const edges = new Set<string>();
    const deg = Array<number>(n).fill(0);
    const addEdge = (u: number, v: number) => {
      const k = u < v ? `${u}-${v}` : `${v}-${u}`;
      if (u !== v && !edges.has(k)) {
        edges.add(k);
        deg[u]++;
        deg[v]++;
      }
    };
    for (let i = 0; i < n; i++) addEdge(i, (i + 1) % n);
    const extra = randInt(rng, 1, n === 5 ? 3 : 5);
    for (let k = 0; k < extra * 3 && edges.size < n + extra; k++) {
      addEdge(randInt(rng, 0, n - 1), randInt(rng, 0, n - 1));
    }

    const oddCount = deg.filter((d) => d % 2 === 1).length;
    const canEuler = oddCount === 0 || oddCount === 2;
    const edgeList = Array.from(edges).map((s) => s.split('-').map(Number) as [number, number]);
    return { pts, edges: edgeList, deg, oddCount, canEuler };
  }, [seed, level]);

  const [picked, setPicked] = useState<boolean | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handlePick = (ans: boolean) => {
    if (done) return;
    setPicked(ans);
    setDone(true);
    const ok = ans === puzzle.canEuler;
    if (ok) sound.correct();
    else sound.wrong();
    onComplete({
      correct: ok,
      score: ok ? 100 + level * 10 : 20,
      timeMs: Math.max(400, Date.now() - startRef.current),
      detail: `奇点 ${puzzle.oddCount}個 → ${puzzle.canEuler ? '一筆書き可能' : '不可能'}`,
    });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">すべての線を1回ずつ通る一筆書きはできる？</div>

      <svg className="euler-svg" viewBox="0 0 200 156" role="img" aria-label="一筆書きグラフ">
        {puzzle.edges.map(([u, v], i) => (
          <line
            key={i}
            x1={puzzle.pts[u][0]}
            y1={puzzle.pts[u][1]}
            x2={puzzle.pts[v][0]}
            y2={puzzle.pts[v][1]}
            stroke="var(--text-primary)"
            strokeWidth="2.4"
          />
        ))}
        {puzzle.pts.map(([x, y], i) => {
          const isOdd = puzzle.deg[i] % 2 === 1;
          return (
            <circle
              key={i}
              cx={x}
              cy={y}
              r="7"
              fill={done && isOdd ? '#f43f5e' : 'var(--bg-app)'}
              stroke="var(--text-primary)"
              strokeWidth="2.4"
            />
          );
        })}
      </svg>

      <div className="choice-grid cols-2">
        {[true, false].map((val) => {
          let cls = 'choice-btn';
          if (done) {
            if (val === puzzle.canEuler) cls += ' is-correct';
            else if (picked === val) cls += ' is-wrong';
          }
          return (
            <button
              key={String(val)}
              type="button"
              className={cls}
              disabled={done}
              onClick={() => handlePick(val)}
            >
              {val ? '一筆書きできる' : 'できない'}
            </button>
          );
        })}
      </div>
    </div>
  );
}
