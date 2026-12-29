import { useEffect, useMemo, useRef, useState } from 'react';
import { createRng, pickOne, randInt, shuffle } from '../engine/random';
import { sound } from '../engine/sound';
import type { GameProps } from '../types/game';

export function SpatialExtras(props: GameProps) {
  const { variant = 'angle-est' } = props;
  if (variant === 'line-len') return <LineLength {...props} />;
  if (variant === 'perimeter') return <PerimeterCalc {...props} />;
  if (variant === 'coord-move') return <CoordMove {...props} />;
  if (variant === 'mirror-point') return <MirrorPoint {...props} />;
  if (variant === 'top-view') return <TopView3D {...props} />;
  if (variant === 'fold-punch') return <FoldPunch {...props} />;
  if (variant === 'intersect') return <IntersectCount {...props} />;
  if (variant === 'tri-area') return <PolygonArea {...props} />;
  return <AngleEstimate {...props} />;
}

function AngleEstimate({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const step = level <= 3 ? 15 : level <= 6 ? 10 : 5;
    const angle = randInt(rng, 2, Math.floor(165 / step)) * step;
    const baseRot = randInt(rng, 0, 359);
    const delta = level <= 3 ? 25 : level <= 6 ? 15 : 10;
    const set = new Set<number>([angle]);
    const offs = [-delta * 2, -delta, delta, delta * 2, delta * 3, -delta * 3];
    while (set.size < 4) {
      const c = angle + pickOne(rng, offs);
      if (c >= 10 && c <= 175 && c !== angle) set.add(c);
    }
    return { angle, baseRot, choices: shuffle(rng, Array.from(set)) };
  }, [seed, level]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const r = 64;
  const cx = 100;
  const cy = 92;
  const a1 = (puzzle.baseRot * Math.PI) / 180;
  const a2 = ((puzzle.baseRot - puzzle.angle) * Math.PI) / 180;
  const x1 = cx + Math.cos(a1) * r;
  const y1 = cy + Math.sin(a1) * r;
  const x2 = cx + Math.cos(a2) * r;
  const y2 = cy + Math.sin(a2) * r;
  const ar = 24;
  const ax1 = cx + Math.cos(a1) * ar;
  const ay1 = cy + Math.sin(a1) * ar;
  const ax2 = cx + Math.cos(a2) * ar;
  const ay2 = cy + Math.sin(a2) * ar;

  const handlePick = (v: number) => {
    if (done) return;
    setPicked(v);
    setDone(true);
    const ok = v === puzzle.angle;
    if (ok) sound.correct(); else sound.wrong();
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(300, Date.now() - startRef.current), detail: `正解は ${puzzle.angle}°` });
  };

  return (
    <div className="game-stage">
      <svg width="200" height="172" viewBox="0 0 200 172" aria-label="角度">
        <path d={`M ${ax1} ${ay1} A ${ar} ${ar} 0 0 0 ${ax2} ${ay2}`} fill="none" stroke="#06b6d4" strokeWidth="2.4" />
        <line x1={cx} y1={cy} x2={x1} y2={y1} stroke="var(--text-primary)" strokeWidth="3" strokeLinecap="round" />
        <line x1={cx} y1={cy} x2={x2} y2={y2} stroke="var(--text-primary)" strokeWidth="3" strokeLinecap="round" />
        <circle cx={cx} cy={cy} r="4" fill="#06b6d4" />
      </svg>
      <div className="choice-grid cols-2">
        {puzzle.choices.map((c) => {
          let cls = 'choice-btn mono';
          if (done) { if (c === puzzle.angle) cls += ' is-correct'; else if (picked === c) cls += ' is-wrong'; }
          return <button key={c} type="button" className={cls} disabled={done} onClick={() => handlePick(c)}>{c}°</button>;
        })}
      </div>
    </div>
  );
}

function LineLength({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const labels = ['A', 'B', 'C', 'D'];
    const colors = ['#06b6d4', '#f59e0b', '#10b981', '#8b5cf6'];
    const step = Math.max(5, 16 - level);
    const base = randInt(rng, 44, 62);
    const lengths = shuffle(rng, [base, base + step, base + step * 2, base + step * 3]);
    const maxLen = Math.max(...lengths);
    const centers = [[56, 44], [164, 44], [56, 118], [164, 118]];
    const lines = labels.map((label, i) => {
      const ang = (randInt(rng, 10, 170) * Math.PI) / 180;
      const half = lengths[i] / 2;
      const [cx, cy] = centers[i];
      return {
        label,
        color: colors[i],
        len: lengths[i],
        isMax: lengths[i] === maxLen,
        x1: cx - Math.cos(ang) * half,
        y1: cy - Math.sin(ang) * half,
        x2: cx + Math.cos(ang) * half,
        y2: cy + Math.sin(ang) * half,
        cx,
        cy,
      };
    });
    const answer = lines.find((l) => l.isMax)!.label;
    return { lines, answer };
  }, [seed, level]);

  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const handlePick = (l: string) => {
    if (done) return;
    setPicked(l);
    setDone(true);
    const ok = l === puzzle.answer;
    if (ok) sound.correct(); else sound.wrong();
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(300, Date.now() - startRef.current), detail: `最長は線分 ${puzzle.answer}` });
  };

  return (
    <div className="game-stage">
      <svg width="220" height="162" viewBox="0 0 220 162" aria-label="線分比較">
        {puzzle.lines.map((l) => (
          <g key={l.label}>
            <line x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={l.color} strokeWidth="4" strokeLinecap="round" />
            <text x={l.cx} y={l.cy - 24} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--text-secondary)">{l.label}</text>
          </g>
        ))}
      </svg>
      <div className="choice-grid cols-2">
        {puzzle.lines.map((l) => {
          let cls = 'choice-btn mono';
          if (done) { if (l.label === puzzle.answer) cls += ' is-correct'; else if (picked === l.label) cls += ' is-wrong'; }
          return <button key={l.label} type="button" className={cls} disabled={done} onClick={() => handlePick(l.label)}>線分 {l.label}</button>;
        })}
      </div>
    </div>
  );
}

function PerimeterCalc({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const count = Math.min(12, 4 + Math.floor(level * 0.8));
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const cells: [number, number][] = [[0, 0]];
    const set = new Set<string>(['0,0']);
    while (cells.length < count) {
      const [bx, by] = pickOne(rng, cells);
      const [dx, dy] = pickOne(rng, dirs);
      const nx = bx + dx; const ny = by + dy;
      const k = `${nx},${ny}`;
      if (!set.has(k) && Math.abs(nx) <= 3 && Math.abs(ny) <= 3) {
        set.add(k);
        cells.push([nx, ny]);
      }
    }
    let perim = 0;
    for (const [x, y] of cells) {
      for (const [dx, dy] of dirs) {
        if (!set.has(`${x + dx},${y + dy}`)) perim++;
      }
    }
    const minX = Math.min(...cells.map((c) => c[0]));
    const minY = Math.min(...cells.map((c) => c[1]));
    const norm = cells.map(([x, y]): [number, number] => [x - minX, y - minY]);
    const opts = new Set<number>([perim]);
    for (const d of shuffle(rng, [-4, -2, 2, 4, 6])) {
      if (opts.size < 4 && perim + d >= 6) opts.add(perim + d);
    }
    return { norm, perim, choices: shuffle(rng, Array.from(opts)) };
  }, [seed, level]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const w = Math.max(...puzzle.norm.map((c) => c[0])) + 1;
  const h = Math.max(...puzzle.norm.map((c) => c[1])) + 1;
  const s = 22;
  const vb = Math.max(w, h, 4) * s + 20;
  const ox = (vb - w * s) / 2;
  const oy = (vb - h * s) / 2;

  const handlePick = (v: number) => {
    if (done) return;
    setPicked(v);
    setDone(true);
    const ok = v === puzzle.perim;
    if (ok) sound.correct(); else sound.wrong();
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(300, Date.now() - startRef.current), detail: `外周の長さは ${puzzle.perim}` });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">1マスの辺＝1として、外周の合計は？</div>
      <svg width="136" height="136" viewBox={`0 0 ${vb} ${vb}`} aria-label="ポリオミノ周長">
        {puzzle.norm.map(([x, y], i) => (
          <rect key={i} x={ox + x * s} y={oy + y * s} width={s} height={s} fill="#06b6d4" fillOpacity="0.85" stroke="var(--bg-app)" strokeWidth="1.5" />
        ))}
      </svg>
      <div className="choice-grid cols-2">
        {puzzle.choices.map((c) => {
          let cls = 'choice-btn mono';
          if (done) { if (c === puzzle.perim) cls += ' is-correct'; else if (picked === c) cls += ' is-wrong'; }
          return <button key={c} type="button" className={cls} disabled={done} onClick={() => handlePick(c)}>{c}</button>;
        })}
      </div>
    </div>
  );
}

function CoordMove({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    let x = randInt(rng, -3, 3);
    let y = randInt(rng, -3, 3);
    const start: [number, number] = [x, y];
    const stepCount = 2 + Math.floor(level / 2);
    const steps: string[] = [];
    for (let i = 0; i < stepCount; i++) {
      const mag = randInt(rng, 1, 3 + Math.floor(level / 3));
      const d = randInt(rng, 0, 3);
      if (d === 0) { x += mag; steps.push(`東(x+${mag})`); }
      else if (d === 1) { x -= mag; steps.push(`西(x-${mag})`); }
      else if (d === 2) { y += mag; steps.push(`北(y+${mag})`); }
      else { y -= mag; steps.push(`南(y-${mag})`); }
    }
    const ans = `(${x}, ${y})`;
    const opts = new Set<string>([ans]);
    const tweaks: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [0, 2], [-2, 0], [1, -1]];
    while (opts.size < 4) {
      const [dx, dy] = pickOne(rng, tweaks);
      opts.add(`(${x + dx}, ${y + dy})`);
    }
    return { start, steps, ans, choices: shuffle(rng, Array.from(opts)) };
  }, [seed, level]);

  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const handlePick = (v: string) => {
    if (done) return;
    setPicked(v);
    setDone(true);
    const ok = v === puzzle.ans;
    if (ok) sound.correct(); else sound.wrong();
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(300, Date.now() - startRef.current), detail: `到達座標 ${puzzle.ans}` });
  };

  return (
    <div className="game-stage">
      <div className="target-badge">
        <span>出発</span>
        <strong className="mono">({puzzle.start[0]}, {puzzle.start[1]})</strong>
      </div>
      <div className="roll-steps">
        {puzzle.steps.map((s, i) => <div key={i} className="roll-chip mono"><span className="roll-text">{s}</span></div>)}
      </div>
      <div className="choice-grid cols-2">
        {puzzle.choices.map((c) => {
          let cls = 'choice-btn mono';
          if (done) { if (c === puzzle.ans) cls += ' is-correct'; else if (picked === c) cls += ' is-wrong'; }
          return <button key={c} type="button" className={cls} disabled={done} onClick={() => handlePick(c)}>{c}</button>;
        })}
      </div>
    </div>
  );
}

function MirrorPoint({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const bound = 4 + level * 2;
    let x = randInt(rng, -bound, bound);
    let y = randInt(rng, -bound, bound);
    if (x === 0) x = 2;
    if (y === 0) y = -3;
    if (Math.abs(x) === Math.abs(y)) y += 1;

    const modes = level <= 3 ? ['x-axis', 'y-axis', 'origin'] : ['x-axis', 'y-axis', 'origin', 'y=x'];
    const mode = pickOne(rng, modes);
    let ax = x, ay = y, axisLabel = '';
    if (mode === 'x-axis') { ax = x; ay = -y; axisLabel = 'X軸に対して対称'; }
    else if (mode === 'y-axis') { ax = -x; ay = y; axisLabel = 'Y軸に対して対称'; }
    else if (mode === 'origin') { ax = -x; ay = -y; axisLabel = '原点(0,0)に対して対称'; }
    else { ax = y; ay = x; axisLabel = '直線 y = x に対して対称'; }

    const ans = `(${ax}, ${ay})`;
    const opts = new Set<string>([ans, `(${x}, ${-y})`, `(${-x}, ${y})`, `(${-x}, ${-y})`, `(${y}, ${x})`, `(${-y}, ${-x})`]);
    opts.delete(`(${x}, ${y})`);
    const list = [ans, ...shuffle(rng, Array.from(opts).filter((o) => o !== ans)).slice(0, 3)];
    return { x, y, axisLabel, ans, choices: shuffle(rng, list) };
  }, [seed, level]);

  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const handlePick = (v: string) => {
    if (done) return;
    setPicked(v);
    setDone(true);
    const ok = v === puzzle.ans;
    if (ok) sound.correct(); else sound.wrong();
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(300, Date.now() - startRef.current), detail: `${puzzle.axisLabel} → ${puzzle.ans}` });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">{puzzle.axisLabel}な点は？</div>
      <div className="math-prompt mono">P ({puzzle.x}, {puzzle.y})</div>
      <div className="choice-grid cols-2">
        {puzzle.choices.map((c) => {
          let cls = 'choice-btn mono';
          if (done) { if (c === puzzle.ans) cls += ' is-correct'; else if (picked === c) cls += ' is-wrong'; }
          return <button key={c} type="button" className={cls} disabled={done} onClick={() => handlePick(c)}>{c}</button>;
        })}
      </div>
    </div>
  );
}

function TopView3D({ seed, level, isActive, onComplete }: GameProps) {
  const dim = level <= 4 ? 3 : 4;
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const occ = new Set<string>();
    const count = Math.min(dim * dim - 2, 4 + Math.floor(level * 0.7));
    while (occ.size < count) {
      occ.add(`${randInt(rng, 0, dim - 1)},${randInt(rng, 0, dim - 1)}`);
    }
    const cubes: { x: number; y: number; z: number }[] = [];
    for (const key of occ) {
      const [r, c] = key.split(',').map(Number);
      const h = randInt(rng, 1, 2);
      for (let z = 0; z < h; z++) cubes.push({ x: c, y: r, z });
    }
    cubes.sort((a, b) => a.x + a.y - (b.x + b.y) || a.z - b.z);

    const keyOf = (s: Set<string>) => Array.from(s).sort().join(';');
    const seen = new Set<string>([keyOf(occ)]);
    const distractors: Set<string>[] = [];
    let guard = 0;
    while (distractors.length < 3 && guard < 100) {
      guard++;
      const mut = new Set(occ);
      const arr = Array.from(mut);
      mut.delete(pickOne(rng, arr));
      mut.add(`${randInt(rng, 0, dim - 1)},${randInt(rng, 0, dim - 1)}`);
      const k = keyOf(mut);
      if (!seen.has(k) && mut.size >= 3) {
        seen.add(k);
        distractors.push(mut);
      }
    }
    const options = shuffle(rng, [
      { cells: occ, isCorrect: true },
      ...distractors.map((cells) => ({ cells, isCorrect: false })),
    ]);
    return { cubes, options };
  }, [seed, level, dim]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const dx = dim === 4 ? 17 : 21;
  const dy = dim === 4 ? 10 : 12;
  const dz = dim === 4 ? 17 : 21;

  const renderTop = (cells: Set<string>) => (
    <svg width="64" height="64" viewBox={`0 0 ${dim * 16 + 4} ${dim * 16 + 4}`} aria-hidden="true">
      {Array.from({ length: dim * dim }, (_, i) => {
        const r = Math.floor(i / dim);
        const c = i % dim;
        const on = cells.has(`${r},${c}`);
        return (
          <rect
            key={i}
            x={2 + c * 16 + 1}
            y={2 + r * 16 + 1}
            width={14}
            height={14}
            rx={2}
            fill={on ? '#06b6d4' : 'transparent'}
            stroke="var(--border-strong)"
            strokeWidth="1"
          />
        );
      })}
    </svg>
  );

  const handlePick = (i: number) => {
    if (done) return;
    setPicked(i);
    setDone(true);
    const ok = puzzle.options[i].isCorrect;
    if (ok) sound.correct(); else sound.wrong();
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(300, Date.now() - startRef.current), detail: '真上から見た2Dシルエット' });
  };

  return (
    <div className="game-stage">
      <svg width="210" height="132" viewBox="0 0 210 132" aria-label="3D積み木">
        {puzzle.cubes.map(({ x, y, z }, idx) => {
          const sx = 105 + (x - y) * dx;
          const sy = 56 + (x + y) * dy - z * dz;
          return (
            <g key={idx}>
              <polygon points={`${sx},${sy - dz} ${sx + dx},${sy - dz + dy} ${sx},${sy - dz + 2 * dy} ${sx - dx},${sy - dz + dy}`} fill="#e0f2fe" stroke="#0f172a" strokeWidth="1.1" />
              <polygon points={`${sx - dx},${sy - dz + dy} ${sx},${sy - dz + 2 * dy} ${sx},${sy + 2 * dy} ${sx - dx},${sy + dy}`} fill="#38bdf8" stroke="#0f172a" strokeWidth="1.1" />
              <polygon points={`${sx},${sy - dz + 2 * dy} ${sx + dx},${sy - dz + dy} ${sx + dx},${sy + dy} ${sx},${sy + 2 * dy}`} fill="#0284c7" stroke="#0f172a" strokeWidth="1.1" />
            </g>
          );
        })}
      </svg>
      <div className="choice-grid cols-2">
        {puzzle.options.map((opt, i) => {
          let cls = 'choice-btn shape-choice';
          if (done) { if (opt.isCorrect) cls += ' is-correct'; else if (picked === i) cls += ' is-wrong'; }
          return <button key={i} type="button" className={cls} disabled={done} onClick={() => handlePick(i)}>{renderTop(opt.cells)}</button>;
        })}
      </div>
    </div>
  );
}

function FoldPunch({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    // Paper folded into top-left 2x2 (or 3x3) quadrant, then punched 1-2 holes
    const q = level <= 4 ? 2 : 3;
    const size = q * 2;
    const holesCount = level <= 2 ? 1 : 2;
    const qHoles = new Set<string>();
    while (qHoles.size < holesCount) {
      qHoles.add(`${randInt(rng, 0, q - 1)},${randInt(rng, 0, q - 1)}`);
    }
    const unfold = (qh: Set<string>) => {
      const full = new Set<string>();
      for (const s of qh) {
        const [r, c] = s.split(',').map(Number);
        full.add(`${r},${c}`);
        full.add(`${r},${size - 1 - c}`);
        full.add(`${size - 1 - r},${c}`);
        full.add(`${size - 1 - r},${size - 1 - c}`);
      }
      return full;
    };
    const correct = unfold(qHoles);
    const keyOf = (s: Set<string>) => Array.from(s).sort().join(';');
    const seen = new Set<string>([keyOf(correct)]);
    const distractors: Set<string>[] = [];
    let guard = 0;
    while (distractors.length < 3 && guard < 100) {
      guard++;
      const alt = new Set<string>();
      while (alt.size < holesCount) alt.add(`${randInt(rng, 0, q - 1)},${randInt(rng, 0, q - 1)}`);
      const uf = unfold(alt);
      const k = keyOf(uf);
      if (!seen.has(k)) {
        seen.add(k);
        distractors.push(uf);
      }
    }
    const options = shuffle(rng, [
      { holes: correct, isCorrect: true },
      ...distractors.map((holes) => ({ holes, isCorrect: false })),
    ]);
    return { q, size, qHoles, options };
  }, [seed, level]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const renderPaper = (holes: Set<string>, n: number, px = 68) => {
    const step = 100 / n;
    return (
      <svg width={px} height={px} viewBox="0 0 100 100" aria-hidden="true">
        <rect x="2" y="2" width="96" height="96" rx="6" fill="var(--surface-card)" stroke="var(--border-strong)" strokeWidth="2" />
        <line x1="50" y1="2" x2="50" y2="98" stroke="var(--border-subtle)" strokeDasharray="3 3" />
        <line x1="2" y1="50" x2="98" y2="50" stroke="var(--border-subtle)" strokeDasharray="3 3" />
        {Array.from(holes).map((s) => {
          const [r, c] = s.split(',').map(Number);
          return <circle key={s} cx={(c + 0.5) * step} cy={(r + 0.5) * step} r={n === 4 ? 7 : 5.5} fill="#06b6d4" />;
        })}
      </svg>
    );
  };

  const handlePick = (i: number) => {
    if (done) return;
    setPicked(i);
    setDone(true);
    const ok = puzzle.options[i].isCorrect;
    if (ok) sound.correct(); else sound.wrong();
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(300, Date.now() - startRef.current), detail: '縦横2回折りの展開パターン' });
  };

  return (
    <div className="game-stage">
      <div className="rotation-reference">
        <span className="ref-label">縦・横に2回折って穴あけ（左上1/4）</span>
        <svg width="70" height="70" viewBox="0 0 100 100" aria-hidden="true">
          <rect x="6" y="6" width="88" height="88" rx="6" fill="var(--surface-card)" stroke="var(--text-primary)" strokeWidth="2.5" />
          {Array.from(puzzle.qHoles).map((s) => {
            const [r, c] = s.split(',').map(Number);
            const step = 88 / puzzle.q;
            return <circle key={s} cx={6 + (c + 0.5) * step} cy={6 + (r + 0.5) * step} r="9" fill="#06b6d4" />;
          })}
        </svg>
      </div>
      <div className="choice-grid cols-2">
        {puzzle.options.map((opt, i) => {
          let cls = 'choice-btn shape-choice';
          if (done) { if (opt.isCorrect) cls += ' is-correct'; else if (picked === i) cls += ' is-wrong'; }
          return <button key={i} type="button" className={cls} disabled={done} onClick={() => handlePick(i)}>{renderPaper(opt.holes, puzzle.size)}</button>;
        })}
      </div>
    </div>
  );
}

function segmentsIntersect(
  a: [number, number], b: [number, number],
  c: [number, number], d: [number, number]
): boolean {
  const ccw = (p1: [number, number], p2: [number, number], p3: [number, number]) =>
    (p3[1] - p1[1]) * (p2[0] - p1[0]) > (p2[1] - p1[1]) * (p3[0] - p1[0]);
  return ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
}

function IntersectCount({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const lineCount = Math.min(7, 3 + Math.floor((level + 1) / 2));
    // Place endpoints distinctly around the perimeter of a circle so no 3 lines share a vertex
    const totalPts = lineCount * 2;
    const angles = Array.from({ length: totalPts }, (_, i) => (i * Math.PI * 2) / totalPts + rng() * 0.12);
    const pts = angles.map((a): [number, number] => [100 + Math.cos(a) * 68, 82 + Math.sin(a) * 68]);
    const perm = shuffle(rng, Array.from({ length: totalPts }, (_, i) => i));
    const segs: [[number, number], [number, number]][] = [];
    for (let i = 0; i < lineCount; i++) segs.push([pts[perm[i * 2]], pts[perm[i * 2 + 1]]]);

    let count = 0;
    for (let i = 0; i < segs.length; i++) {
      for (let j = i + 1; j < segs.length; j++) {
        if (segmentsIntersect(segs[i][0], segs[i][1], segs[j][0], segs[j][1])) count++;
      }
    }
    const opts = new Set<number>([count]);
    for (const d of shuffle(rng, [-2, -1, 1, 2, 3])) {
      if (opts.size < 4 && count + d >= 0) opts.add(count + d);
    }
    return { segs, count, choices: shuffle(rng, Array.from(opts)) };
  }, [seed, level]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const handlePick = (v: number) => {
    if (done) return;
    setPicked(v);
    setDone(true);
    const ok = v === puzzle.count;
    if (ok) sound.correct(); else sound.wrong();
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(300, Date.now() - startRef.current), detail: `交点は ${puzzle.count}個` });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">線分どうしの交点は全部で何個？</div>
      <svg width="200" height="164" viewBox="0 0 200 164" aria-label="交点カウント">
        <circle cx="100" cy="82" r="68" fill="none" stroke="var(--border-subtle)" strokeDasharray="3 3" />
        {puzzle.segs.map(([p1, p2], i) => (
          <line key={i} x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke="var(--text-primary)" strokeWidth="2.4" strokeLinecap="round" />
        ))}
      </svg>
      <div className="choice-grid cols-2">
        {puzzle.choices.map((c) => {
          let cls = 'choice-btn mono';
          if (done) { if (c === puzzle.count) cls += ' is-correct'; else if (picked === c) cls += ' is-wrong'; }
          return <button key={c} type="button" className={cls} disabled={done} onClick={() => handlePick(c)}>{c}個</button>;
        })}
      </div>
    </div>
  );
}

function PolygonArea({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const n = level <= 4 ? 5 : 6;
    const isTri = rng() < 0.65;
    const base = randInt(rng, 2, n - 1);
    const height = randInt(rng, 2, n - 1);
    const x0 = randInt(rng, 0, n - 1 - base);
    const y0 = randInt(rng, 0, n - 1 - height);

    let pts: [number, number][] = [];
    let area = 0;
    if (isTri) {
      // Ensure even base*height so area is clean integer
      const b = base % 2 === 1 && height % 2 === 1 ? Math.min(n - 1, base + 1) : base;
      const sx = Math.min(x0, n - 1 - b);
      const topX = randInt(rng, sx, sx + b);
      pts = [[sx, y0 + height], [sx + b, y0 + height], [topX, y0]];
      area = (b * height) / 2;
    } else {
      // Trapezoid or parallelogram
      const topW = randInt(rng, 1, base);
      const sumW = base + topW;
      const adjTop = sumW % 2 === 1 && height % 2 === 1 ? Math.max(1, topW - 1) : topW;
      pts = [[x0, y0 + height], [x0 + base, y0 + height], [x0 + adjTop, y0], [x0, y0]];
      area = ((base + adjTop) * height) / 2;
    }

    const opts = new Set<number>([area]);
    for (const d of shuffle(rng, [-3, -2, -1, 1, 2, 3, 4])) {
      if (opts.size < 4 && area + d >= 1) opts.add(area + d);
    }
    return { n, pts, area, choices: shuffle(rng, Array.from(opts)) };
  }, [seed, level]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const cell = 24;
  const pad = 16;
  const span = (puzzle.n - 1) * cell;
  const vb = span + pad * 2;
  const polyStr = puzzle.pts.map(([x, y]) => `${pad + x * cell},${pad + y * cell}`).join(' ');

  const handlePick = (v: number) => {
    if (done) return;
    setPicked(v);
    setDone(true);
    const ok = v === puzzle.area;
    if (ok) sound.correct(); else sound.wrong();
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(300, Date.now() - startRef.current), detail: `図形の面積は ${puzzle.area}` });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">1マス＝面積1のとき、青い図形の面積は？</div>
      <svg width="160" height="160" viewBox={`0 0 ${vb} ${vb}`} aria-label="格子図形面積">
        {Array.from({ length: puzzle.n }, (_, i) => (
          <g key={i}>
            <line x1={pad} y1={pad + i * cell} x2={pad + span} y2={pad + i * cell} stroke="var(--border-subtle)" />
            <line x1={pad + i * cell} y1={pad} x2={pad + i * cell} y2={pad + span} stroke="var(--border-subtle)" />
          </g>
        ))}
        <polygon points={polyStr} fill="rgba(6,182,212,0.32)" stroke="#06b6d4" strokeWidth="2.4" strokeLinejoin="round" />
      </svg>
      <div className="choice-grid cols-2">
        {puzzle.choices.map((c) => {
          let cls = 'choice-btn mono';
          if (done) { if (c === puzzle.area) cls += ' is-correct'; else if (picked === c) cls += ' is-wrong'; }
          return <button key={c} type="button" className={cls} disabled={done} onClick={() => handlePick(c)}>{c}</button>;
        })}
      </div>
    </div>
  );
}
