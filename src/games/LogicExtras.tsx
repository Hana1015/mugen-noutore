import { useEffect, useMemo, useRef, useState } from 'react';
import { createRng, pickOne, randInt, shuffle } from '../engine/random';
import { sound } from '../engine/sound';
import type { GameProps } from '../types/game';
import { HitoriMini, MiniKakuro, ShortestPath, SkyscraperView } from './LogicPuzzles';

export function LogicExtras(props: GameProps) {
  const { variant = 'mastermind' } = props;
  if (variant === 'minesweeper') return <MinesweeperSafe {...props} />;
  if (variant === 'nonogram') return <NonogramMini {...props} />;
  if (variant === 'venn-set') return <VennSet {...props} />;
  if (variant === 'truth-table') return <TruthTable {...props} />;
  if (variant === 'parity-coin') return <ParityCoin {...props} />;
  if (variant === 'knight-tour') return <KnightMoves {...props} />;
  if (variant === 'knapsack') return <KnapsackSubset {...props} />;
  if (variant === 'water-jug') return <WaterJugPuzzle {...props} />;
  if (variant === 'graph-color') return <GraphColor {...props} />;
  if (variant === 'bipartite') return <BipartiteCheck {...props} />;
  if (variant === 'shortest-path') return <ShortestPath {...props} />;
  if (variant === 'skyscraper-view') return <SkyscraperView {...props} />;
  if (variant === 'mini-kakuro') return <MiniKakuro {...props} />;
  if (variant === 'hitori-mini') return <HitoriMini {...props} />;
  return <MastermindClue {...props} />;
}

function scoreHB(secret: string, guess: string): { h: number; b: number } {
  let h = 0;
  let b = 0;
  for (let i = 0; i < secret.length; i++) {
    if (guess[i] === secret[i]) h++;
    else if (secret.includes(guess[i])) b++;
  }
  return { h, b };
}

function MastermindClue({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const len = level <= 4 ? 3 : 4;
    const digits = shuffle(rng, ['1', '2', '3', '4', '5', '6', '7', '8', '9']);
    const secret = digits.slice(0, len).join('');
    const clues: { guess: string; h: number; b: number }[] = [];
    const usedG = new Set<string>([secret]);
    while (clues.length < 3) {
      const g = shuffle(rng, digits.slice(0, len + 2)).slice(0, len).join('');
      if (!usedG.has(g)) {
        usedG.add(g);
        clues.push({ guess: g, ...scoreHB(secret, g) });
      }
    }
    // Generate 3 distractors that VIOLATE at least one clue!
    const distractors = new Set<string>();
    let guard = 0;
    while (distractors.size < 3 && guard < 200) {
      guard++;
      const cand = shuffle(rng, digits.slice(0, len + 3)).slice(0, len).join('');
      if (cand === secret || distractors.has(cand)) continue;
      const matchesAll = clues.every((cl) => {
        const sc = scoreHB(cand, cl.guess);
        return sc.h === cl.h && sc.b === cl.b;
      });
      if (!matchesAll) distractors.add(cand);
    }
    return { secret, clues, choices: shuffle(rng, [secret, ...Array.from(distractors)]) };
  }, [seed, level]);

  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const handlePick = (v: string) => {
    if (done) return;
    setPicked(v);
    setDone(true);
    const ok = v === puzzle.secret;
    if (ok) sound.correct(); else sound.wrong();
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(400, Date.now() - startRef.current), detail: `秘密の数字は ${puzzle.secret}` });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">H＝位置も数字も一致 ／ B＝数字だけ一致</div>
      <div className="kk-list">
        {puzzle.clues.map((c, i) => (
          <div key={i} className="kk-row mono" style={{ justifyContent: 'space-between' }}>
            <strong>{c.guess}</strong>
            <span>{c.h}H · {c.b}B</span>
          </div>
        ))}
      </div>
      <div className="choice-grid cols-2">
        {puzzle.choices.map((c) => {
          let cls = 'choice-btn mono';
          if (done) { if (c === puzzle.secret) cls += ' is-correct'; else if (picked === c) cls += ' is-wrong'; }
          return <button key={c} type="button" className={cls} disabled={done} onClick={() => handlePick(c)}>{c}</button>;
        })}
      </div>
    </div>
  );
}

function MinesweeperSafe({ seed, level, isActive, onComplete }: GameProps) {
  const size = level <= 3 ? 4 : level <= 7 ? 5 : 6;
  const total = size * size;

  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const neighbors = (idx: number) => {
      const r = Math.floor(idx / size);
      const c = idx % size;
      const out: number[] = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr; const nc = c + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) out.push(nr * size + nc);
        }
      }
      return out;
    };

    const mineIdx = randInt(rng, 0, total - 1);
    const mineNbrs = neighbors(mineIdx);
    const clueIdx = pickOne(rng, mineNbrs);
    // Keep mineIdx + 2-4 decoy cells hidden, reveal all neighbors of clueIdx EXCEPT mineIdx so clueIdx unambiguously forces mineIdx!
    const clueNbrs = new Set(neighbors(clueIdx));
    const hidden = new Set<number>([mineIdx]);
    const decoyPool = shuffle(
      rng,
      Array.from({ length: total }, (_, i) => i).filter((i) => i !== mineIdx && i !== clueIdx && !clueNbrs.has(i))
    );
    const decoyCount = Math.min(decoyPool.length, 3 + Math.floor(level / 2));
    for (let i = 0; i < decoyCount; i++) hidden.add(decoyPool[i]);

    const counts = Array.from({ length: total }, (_, i) =>
      neighbors(i).includes(mineIdx) ? 1 : 0
    );
    return { mineIdx, hidden, counts };
  }, [seed, level, size, total]);

  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const handleTap = (idx: number) => {
    if (done || !puzzle.hidden.has(idx)) return;
    setPicked(idx);
    setDone(true);
    const ok = idx === puzzle.mineIdx;
    if (ok) sound.correct(); else sound.wrong();
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(350, Date.now() - startRef.current), detail: ok ? '地雷マスを特定' : '数字「1」の周囲から確定します' });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">{size}×{size} 盤面 — 確実に地雷が埋まっている「？」をタップ</div>
      <div className="schulte-grid" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
        {Array.from({ length: total }, (_, idx) => {
          const isHidden = puzzle.hidden.has(idx);
          let cls = 'schulte-cell mono';
          if (!isHidden) cls += ' is-cleared';
          if (done && idx === puzzle.mineIdx) cls += ' is-correct';
          else if (done && picked === idx) cls += ' is-wrong';
          return (
            <button
              key={idx}
              type="button"
              className={cls}
              disabled={done || !isHidden}
              onClick={() => handleTap(idx)}
            >
              {isHidden ? (done && idx === puzzle.mineIdx ? '💣' : '?') : puzzle.counts[idx] || ''}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function runLengths(line: boolean[]): number[] {
  const runs: number[] = [];
  let cur = 0;
  for (const v of line) {
    if (v) cur++;
    else if (cur > 0) { runs.push(cur); cur = 0; }
  }
  if (cur > 0) runs.push(cur);
  return runs.length > 0 ? runs : [0];
}

function NonogramMini({ seed, level, isActive, onComplete }: GameProps) {
  // Scales grid: Lv1-2 = 3x3, Lv3-5 = 4x4, Lv6+ = 5x5
  const n = level <= 2 ? 3 : level <= 5 ? 4 : 5;

  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const target = Array.from({ length: n * n }, () => rng() < 0.56);
    if (!target.some(Boolean)) target[0] = true;
    const rowClues = Array.from({ length: n }, (_, r) =>
      runLengths(Array.from({ length: n }, (_, c) => target[r * n + c]))
    );
    const colClues = Array.from({ length: n }, (_, c) =>
      runLengths(Array.from({ length: n }, (_, r) => target[r * n + c]))
    );
    return { rowClues, colClues };
  }, [seed, n]);

  const [grid, setGrid] = useState<boolean[]>(() => Array<boolean>(n * n).fill(false));
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const handleToggle = (idx: number) => {
    if (done) return;
    sound.tap();
    const next = [...grid];
    next[idx] = !next[idx];
    setGrid(next);

    // Check if ALL row clues AND ALL col clues match (any valid solution accepted!)
    const rowsOk = puzzle.rowClues.every((clue, r) => {
      const got = runLengths(Array.from({ length: n }, (_, c) => next[r * n + c]));
      return got.length === clue.length && got.every((v, i) => v === clue[i]);
    });
    const colsOk = puzzle.colClues.every((clue, c) => {
      const got = runLengths(Array.from({ length: n }, (_, r) => next[r * n + c]));
      return got.length === clue.length && got.every((v, i) => v === clue[i]);
    });

    if (rowsOk && colsOk) {
      setDone(true);
      sound.correct();
      onComplete({
        correct: true,
        score: 100,
        timeMs: Math.max(400, Date.now() - startRef.current),
        detail: `${n}×${n} ノノグラム完成`,
      });
    }
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">{n}×{n} 縦横の連続マス数ヒント通りに塗る</div>
      <div className="nono-wrap" style={{ gridTemplateColumns: `44px repeat(${n}, 1fr)` }}>
        <div />
        {puzzle.colClues.map((c, i) => (
          <div key={i} className="nono-col-clue mono">{c.join('\n')}</div>
        ))}
        {Array.from({ length: n }, (_, r) => (
          <div key={r} style={{ display: 'contents' }}>
            <div className="nono-row-clue mono">{puzzle.rowClues[r].join(' ')}</div>
            {Array.from({ length: n }, (_, c) => {
              const idx = r * n + c;
              return (
                <button
                  key={idx}
                  type="button"
                  className={`nono-cell ${grid[idx] ? 'is-on' : ''} ${done && grid[idx] ? 'is-done' : ''}`}
                  disabled={done}
                  onClick={() => handleToggle(idx)}
                  aria-label={`行${r + 1}列${c + 1}`}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function VennSet({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const maxV = Math.min(20, 8 + level * 2);
    const all = Array.from({ length: maxV }, (_, i) => i + 1);
    const sizeA = Math.min(7, 3 + Math.floor(level / 2));
    const sizeB = Math.min(7, 3 + Math.floor(level / 2));
    const A = shuffle(rng, all).slice(0, sizeA).sort((a, b) => a - b);
    const B = shuffle(rng, all).slice(0, sizeB).sort((a, b) => a - b);
    const setA = new Set(A);
    const setB = new Set(B);
    const op = pickOne(rng, ['union', 'inter', 'diff'] as const);
    let ans = 0;
    let ask = '';
    if (op === 'union') { ans = new Set([...A, ...B]).size; ask = '|A ∪ B|（和集合の要素数）'; }
    else if (op === 'inter') { ans = A.filter((x) => setB.has(x)).length; ask = '|A ∩ B|（共通部分の要素数）'; }
    else { ans = A.filter((x) => !setB.has(x)).length; ask = '|A − B|（Aのみにある要素数）'; }
    if (setA.size === 0) ans = 0;

    const opts = new Set<number>([ans]);
    for (const d of shuffle(rng, [-2, -1, 1, 2, 3])) {
      if (opts.size < 4 && ans + d >= 0) opts.add(ans + d);
    }
    return { A, B, ask, ans, choices: shuffle(rng, Array.from(opts)) };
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
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(300, Date.now() - startRef.current), detail: `${puzzle.ask} = ${puzzle.ans}` });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">{puzzle.ask}</div>
      <div className="kk-list mono">
        <div className="kk-row"><strong>A =</strong><span>{`{ ${puzzle.A.join(', ')} }`}</span></div>
        <div className="kk-row"><strong>B =</strong><span>{`{ ${puzzle.B.join(', ')} }`}</span></div>
      </div>
      <div className="choice-grid cols-2">
        {puzzle.choices.map((c) => {
          let cls = 'choice-btn mono';
          if (done) { if (c === puzzle.ans) cls += ' is-correct'; else if (picked === c) cls += ' is-wrong'; }
          return <button key={c} type="button" className={cls} disabled={done} onClick={() => handlePick(c)}>{c}個</button>;
        })}
      </div>
    </div>
  );
}

function TruthTable({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const p = rng() < 0.5;
    const q = rng() < 0.5;
    const r = rng() < 0.5;
    const imp = (a: boolean, b: boolean) => !a || b;
    const templates = [
      { expr: 'P → Q', val: imp(p, q), useR: false },
      { expr: '¬P ∨ Q', val: !p || q, useR: false },
      { expr: '¬(P ∧ Q)', val: !(p && q), useR: false },
      { expr: '(P ∧ Q) → R', val: imp(p && q, r), useR: true },
      { expr: '(P ∨ ¬Q) ∧ R', val: (p || !q) && r, useR: true },
      { expr: '¬Q → ¬P', val: imp(!q, !p), useR: false },
      { expr: '(P → Q) ∧ (Q → R)', val: imp(p, q) && imp(q, r), useR: true },
    ];
    const pool = level <= 2 ? templates.slice(0, 4) : templates;
    const picked = pickOne(rng, pool);
    return { p, q, r, ...picked };
  }, [seed, level]);

  const [picked, setPicked] = useState<boolean | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const handlePick = (v: boolean) => {
    if (done) return;
    setPicked(v);
    setDone(true);
    const ok = v === puzzle.val;
    if (ok) sound.correct(); else sound.wrong();
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(300, Date.now() - startRef.current), detail: `${puzzle.expr} は「${puzzle.val ? '真 (T)' : '偽 (F)'}」` });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner mono">
        P={puzzle.p ? 'T' : 'F'} · Q={puzzle.q ? 'T' : 'F'}{puzzle.useR ? ` · R=${puzzle.r ? 'T' : 'F'}` : ''}
      </div>
      <div className="math-prompt mono">{puzzle.expr}</div>
      <div className="sub-status">¬否定 · ∧かつ · ∨または · →ならば</div>
      <div className="choice-grid cols-2">
        {[true, false].map((v) => {
          let cls = 'choice-btn';
          if (done) { if (v === puzzle.val) cls += ' is-correct'; else if (picked === v) cls += ' is-wrong'; }
          return <button key={String(v)} type="button" className={cls} disabled={done} onClick={() => handlePick(v)}>{v ? '真 (True)' : '偽 (False)'}</button>;
        })}
      </div>
    </div>
  );
}

function ParityCoin({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const totalCoins = 4 + randInt(rng, 0, 4 + Math.min(8, level));
    const initHeads = randInt(rng, 1, totalCoins - 1);
    const flipPerMove = pickOne(rng, [2, 3]);
    const moves = randInt(rng, 2, 5 + level);
    // Flipping k coins changes parity of heads by (k mod 2) each move!
    const finalParity = (initHeads + moves * flipPerMove) % 2;
    const isEven = finalParity === 0;
    return { totalCoins, initHeads, flipPerMove, moves, isEven };
  }, [seed, level]);

  const [picked, setPicked] = useState<boolean | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const handlePick = (v: boolean) => {
    if (done) return;
    setPicked(v);
    setDone(true);
    const ok = v === puzzle.isEven;
    if (ok) sound.correct(); else sound.wrong();
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(300, Date.now() - startRef.current), detail: `初期表${puzzle.initHeads} + ${puzzle.moves}回×${puzzle.flipPerMove}枚 → ${puzzle.isEven ? '偶数' : '奇数'}` });
  };

  return (
    <div className="game-stage">
      <div className="kk-list">
        <div className="kk-row"><span>コイン合計 <strong className="mono">{puzzle.totalCoins}枚</strong>（最初、表は <strong className="mono">{puzzle.initHeads}枚</strong>）</span></div>
        <div className="kk-row"><span>1回につき好きな <strong className="mono">{puzzle.flipPerMove}枚</strong> を同時に裏返す操作を <strong className="mono">{puzzle.moves}回</strong> 行う</span></div>
      </div>
      <div className="pill-banner">最後に「表」のコイン枚数は？</div>
      <div className="choice-grid cols-2">
        {[true, false].map((v) => {
          let cls = 'choice-btn';
          if (done) { if (v === puzzle.isEven) cls += ' is-correct'; else if (picked === v) cls += ' is-wrong'; }
          return <button key={String(v)} type="button" className={cls} disabled={done} onClick={() => handlePick(v)}>{v ? '必ず偶数枚' : '必ず奇数枚'}</button>;
        })}
      </div>
    </div>
  );
}

function KnightMoves({ seed, level, isActive, onComplete }: GameProps) {
  const n = level <= 3 ? 4 : level <= 7 ? 5 : 6;

  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const sr = randInt(rng, 0, n - 1);
    const sc = randInt(rng, 0, n - 1);
    const dirs = [[2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]];
    const dist = Array.from({ length: n * n }, () => -1);
    const q = [sr * n + sc];
    dist[sr * n + sc] = 0;
    while (q.length > 0) {
      const cur = q.shift()!;
      const r = Math.floor(cur / n); const c = cur % n;
      for (const [dr, dc] of dirs) {
        const nr = r + dr; const nc = c + dc;
        if (nr >= 0 && nr < n && nc >= 0 && nc < n && dist[nr * n + nc] === -1) {
          dist[nr * n + nc] = dist[cur] + 1;
          q.push(nr * n + nc);
        }
      }
    }
    const candidates = dist.map((d, idx) => ({ d, idx })).filter((x) => x.d >= 1 && x.d <= 4);
    const target = pickOne(rng, candidates);
    const ans = target.d;
    return { start: sr * n + sc, goal: target.idx, ans };
  }, [seed, n]);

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
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(300, Date.now() - startRef.current), detail: `最短 ${puzzle.ans}手` });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">♞ から ★ へL字移動する最短手数は？</div>
      <div className="chess-grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {Array.from({ length: n * n }, (_, i) => {
          const r = Math.floor(i / n); const c = i % n;
          return (
            <div key={i} className={`chess-cell ${(r + c) % 2 === 1 ? 'is-dark' : ''}`}>
              {i === puzzle.start ? '♞' : i === puzzle.goal ? '★' : ''}
            </div>
          );
        })}
      </div>
      <div className="choice-grid cols-2">
        {[1, 2, 3, 4].map((d) => {
          let cls = 'choice-btn mono';
          if (done) { if (d === puzzle.ans) cls += ' is-correct'; else if (picked === d) cls += ' is-wrong'; }
          return <button key={d} type="button" className={cls} disabled={done} onClick={() => handlePick(d)}>{d}手</button>;
        })}
      </div>
    </div>
  );
}

function KnapsackSubset({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const count = Math.min(8, 4 + Math.floor(level / 2));
    const maxW = 8 + level * 4;
    const weights = Array.from({ length: count }, () => randInt(rng, 2, maxW));
    const chosenCount = Math.min(count - 1, Math.max(2, Math.floor(count / 2)));
    const chosenIdx = shuffle(rng, Array.from({ length: count }, (_, i) => i)).slice(0, chosenCount);
    const target = chosenIdx.reduce((s, i) => s + weights[i], 0);
    return { weights, target };
  }, [seed, level]);

  const [selected, setSelected] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const sum = selected.reduce((s, i) => s + puzzle.weights[i], 0);

  const handleToggle = (idx: number) => {
    if (done) return;
    sound.tap();
    const next = selected.includes(idx) ? selected.filter((i) => i !== idx) : [...selected, idx];
    setSelected(next);
    const nextSum = next.reduce((s, i) => s + puzzle.weights[i], 0);
    if (nextSum === puzzle.target) {
      setDone(true);
      sound.correct();
      onComplete({
        correct: true,
        score: 100,
        timeMs: Math.max(350, Date.now() - startRef.current),
        detail: `${next.map((i) => puzzle.weights[i]).join(' + ')} = ${puzzle.target}`,
      });
    }
  };

  return (
    <div className="game-stage">
      <div className="target-badge">
        <span>目標重量</span>
        <strong className="mono">{puzzle.target}kg</strong>
      </div>
      <div className={`pill-banner ${sum > puzzle.target ? 'is-danger' : ''}`}>
        現在の合計：<strong className="mono">{sum}kg</strong>
      </div>
      <div className="digits-row">
        {puzzle.weights.map((w, i) => (
          <button
            key={i}
            type="button"
            className={`digit-tile mono ${selected.includes(i) ? 'is-selected' : ''} ${done && selected.includes(i) ? 'is-correct' : ''}`}
            disabled={done}
            onClick={() => handleToggle(i)}
          >
            {w}
          </button>
        ))}
      </div>
    </div>
  );
}

function WaterJugPuzzle({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const pairs: [number, number][] =
      level <= 2
        ? [[5, 3], [4, 3], [5, 2], [7, 4]]
        : [[7, 5], [8, 5], [9, 4], [11, 7], [10, 7], [13, 9]];
    const [capA, capB] = pickOne(rng, pairs);
    // BFS to find reachable targets in 2..5 moves
    const dist = new Map<string, number>([['0,0', 0]]);
    const q: [number, number][] = [[0, 0]];
    const reachable = new Map<number, number>();
    while (q.length > 0) {
      const [a, b] = q.shift()!;
      const d = dist.get(`${a},${b}`)!;
      if (a > 0 && a !== capA && a !== capB && !reachable.has(a)) reachable.set(a, d);
      if (b > 0 && b !== capA && b !== capB && !reachable.has(b)) reachable.set(b, d);
      if (d >= 6) continue;
      const pAB = Math.min(a, capB - b);
      const pBA = Math.min(b, capA - a);
      const nexts: [number, number][] = [
        [capA, b], [a, capB], [0, b], [a, 0],
        [a - pAB, b + pAB], [a + pBA, b - pBA],
      ];
      for (const [na, nb] of nexts) {
        const k = `${na},${nb}`;
        if (!dist.has(k)) { dist.set(k, d + 1); q.push([na, nb]); }
      }
    }
    const cands = Array.from(reachable.entries()).filter(([, d]) => d >= 2 && d <= 6);
    const [target, minSteps] = pickOne(rng, cands.length ? cands : [[capA - capB, 2]]);
    return { capA, capB, target, minSteps };
  }, [seed, level]);

  const [a, setA] = useState(0);
  const [b, setB] = useState(0);
  const [steps, setSteps] = useState(0);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const apply = (na: number, nb: number) => {
    if (done || (na === a && nb === b)) return;
    const ns = steps + 1;
    setA(na); setB(nb); setSteps(ns);
    if (na === puzzle.target || nb === puzzle.target) {
      setDone(true);
      sound.correct();
      onComplete({
        correct: true,
        score: 100,
        timeMs: Math.max(400, Date.now() - startRef.current),
        detail: `${ns}手で ${puzzle.target}L 計量成功`,
      });
    } else {
      sound.tap();
    }
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">
        どちらか一方にちょうど <strong className="mono">{puzzle.target}L</strong> を作る（手数 {steps}）
      </div>

      <div className="jugs-row">
        {[
          { label: `A (${puzzle.capA}L)`, cur: a, cap: puzzle.capA },
          { label: `B (${puzzle.capB}L)`, cur: b, cap: puzzle.capB },
        ].map((j) => (
          <div key={j.label} className="jug-box">
            <div className="jug-tank">
              <div className="jug-water" style={{ height: `${(j.cur / j.cap) * 100}%` }} />
              <span className="jug-val mono">{j.cur}L</span>
            </div>
            <span className="jug-cap mono">{j.label}</span>
          </div>
        ))}
      </div>

      <div className="jug-actions">
        <button type="button" className="mini-ghost-btn" disabled={done} onClick={() => apply(puzzle.capA, b)}>Aを満たす</button>
        <button type="button" className="mini-ghost-btn" disabled={done} onClick={() => apply(a, puzzle.capB)}>Bを満たす</button>
        <button type="button" className="mini-ghost-btn" disabled={done} onClick={() => apply(0, b)}>Aを空に</button>
        <button type="button" className="mini-ghost-btn" disabled={done} onClick={() => apply(a, 0)}>Bを空に</button>
        <button type="button" className="mini-ghost-btn" disabled={done} onClick={() => { const p = Math.min(a, puzzle.capB - b); apply(a - p, b + p); }}>A → B</button>
        <button type="button" className="mini-ghost-btn" disabled={done} onClick={() => { const p = Math.min(b, puzzle.capA - a); apply(a + p, b - p); }}>B → A</button>
      </div>
    </div>
  );
}

function chromaticNumber(n: number, edges: [number, number][]): number {
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const [u, v] of edges) { adj[u].push(v); adj[v].push(u); }
  const canColor = (k: number): boolean => {
    const col = new Array<number>(n).fill(0);
    const dfs = (v: number): boolean => {
      if (v === n) return true;
      for (let c = 1; c <= k; c++) {
        if (adj[v].every((nb) => col[nb] !== c)) {
          col[v] = c;
          if (dfs(v + 1)) return true;
          col[v] = 0;
        }
      }
      return false;
    };
    return dfs(0);
  };
  for (let k = 1; k <= 4; k++) if (canColor(k)) return k;
  return 4;
}

function GraphColor({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const n = Math.min(7, 4 + Math.floor((level + 1) / 3));
    const pts = Array.from({ length: n }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
      return [Math.round(100 + Math.cos(a) * 58), Math.round(74 + Math.sin(a) * 50)] as const;
    });
    const edgeSet = new Set<string>();
    const add = (u: number, v: number) => {
      if (u !== v) edgeSet.add(u < v ? `${u}-${v}` : `${v}-${u}`);
    };
    for (let i = 0; i < n; i++) add(i, (i + 1) % n);
    const extras = randInt(rng, 0, Math.min(5, 1 + Math.floor(level / 2)));
    for (let k = 0; k < extras; k++) add(randInt(rng, 0, n - 1), randInt(rng, 0, n - 1));
    const edges = Array.from(edgeSet).map((s) => s.split('-').map(Number) as [number, number]);
    const ans = chromaticNumber(n, edges);
    return { pts, edges, ans };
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
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(350, Date.now() - startRef.current), detail: `最小彩色数は ${puzzle.ans}色` });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">線で結ばれた頂点を違う色で塗る最小色数は？</div>
      <svg className="euler-svg" viewBox="0 0 200 148" aria-label="グラフ彩色">
        {puzzle.edges.map(([u, v], i) => (
          <line key={i} x1={puzzle.pts[u][0]} y1={puzzle.pts[u][1]} x2={puzzle.pts[v][0]} y2={puzzle.pts[v][1]} stroke="var(--text-primary)" strokeWidth="2.2" />
        ))}
        {puzzle.pts.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="7" fill="var(--bg-app)" stroke="var(--text-primary)" strokeWidth="2.4" />
        ))}
      </svg>
      <div className="choice-grid cols-3">
        {[2, 3, 4].map((k) => {
          let cls = 'choice-btn mono';
          if (done) { if (k === puzzle.ans) cls += ' is-correct'; else if (picked === k) cls += ' is-wrong'; }
          return <button key={k} type="button" className={cls} disabled={done} onClick={() => handlePick(k)}>{k}色</button>;
        })}
      </div>
    </div>
  );
}

function BipartiteCheck({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const n = Math.min(8, 5 + Math.floor(level / 3));
    const pts = Array.from({ length: n }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
      return [Math.round(100 + Math.cos(a) * 60), Math.round(74 + Math.sin(a) * 52)] as const;
    });
    const makeBip = rng() < 0.5;
    const edgeSet = new Set<string>();
    const add = (u: number, v: number) => {
      if (u !== v) edgeSet.add(u < v ? `${u}-${v}` : `${v}-${u}`);
    };
    if (makeBip) {
      // Connect only across even/odd partition so guaranteed bipartite
      const left = Array.from({ length: n }, (_, i) => i).filter((i) => i % 2 === 0);
      const right = Array.from({ length: n }, (_, i) => i).filter((i) => i % 2 === 1);
      for (const u of left) add(u, pickOne(rng, right));
      for (const v of right) add(pickOne(rng, left), v);
      for (let k = 0; k < 2 + Math.floor(level / 3); k++) add(pickOne(rng, left), pickOne(rng, right));
    } else {
      for (let i = 0; i < n; i++) add(i, (i + 1) % n);
      // Add an odd cycle (triangle) explicitly
      const base = randInt(rng, 0, n - 1);
      add(base, (base + 2) % n);
      add(randInt(rng, 0, n - 1), randInt(rng, 0, n - 1));
    }
    const edges = Array.from(edgeSet).map((s) => s.split('-').map(Number) as [number, number]);
    const isBip = chromaticNumber(n, edges) <= 2;
    return { pts, edges, isBip };
  }, [seed, level]);

  const [picked, setPicked] = useState<boolean | null>(null);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());
  useEffect(() => { if (isActive && !done) startRef.current = Date.now(); }, [isActive, done]);

  const handlePick = (v: boolean) => {
    if (done) return;
    setPicked(v);
    setDone(true);
    const ok = v === puzzle.isBip;
    if (ok) sound.correct(); else sound.wrong();
    onComplete({ correct: ok, score: ok ? 100 : 0, timeMs: Math.max(350, Date.now() - startRef.current), detail: puzzle.isBip ? '奇閉路なし（2色塗り可能）' : '奇閉路あり（2色では不可）' });
  };

  return (
    <div className="game-stage">
      <div className="pill-banner">隣り合う頂点を「2色だけ」で塗り分けられる？</div>
      <svg className="euler-svg" viewBox="0 0 200 148" aria-label="二部グラフ判定">
        {puzzle.edges.map(([u, v], i) => (
          <line key={i} x1={puzzle.pts[u][0]} y1={puzzle.pts[u][1]} x2={puzzle.pts[v][0]} y2={puzzle.pts[v][1]} stroke="var(--text-primary)" strokeWidth="2.2" />
        ))}
        {puzzle.pts.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="7" fill="var(--bg-app)" stroke="var(--text-primary)" strokeWidth="2.4" />
        ))}
      </svg>
      <div className="choice-grid cols-2">
        {[true, false].map((v) => {
          let cls = 'choice-btn';
          if (done) { if (v === puzzle.isBip) cls += ' is-correct'; else if (picked === v) cls += ' is-wrong'; }
          return <button key={String(v)} type="button" className={cls} disabled={done} onClick={() => handlePick(v)}>{v ? '2色で塗れる' : '塗れない'}</button>;
        })}
      </div>
    </div>
  );
}
