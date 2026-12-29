import { useEffect, useMemo, useRef, useState } from 'react';
import { createRng, shuffle } from '../engine/random';
import { sound } from '../engine/sound';
import type { GameProps } from '../types/game';

const BASE_9X9 = [
  1, 2, 3, 4, 5, 6, 7, 8, 9,
  4, 5, 6, 7, 8, 9, 1, 2, 3,
  7, 8, 9, 1, 2, 3, 4, 5, 6,
  2, 3, 4, 5, 6, 7, 8, 9, 1,
  5, 6, 7, 8, 9, 1, 2, 3, 4,
  8, 9, 1, 2, 3, 4, 5, 6, 7,
  3, 4, 5, 6, 7, 8, 9, 1, 2,
  6, 7, 8, 9, 1, 2, 3, 4, 5,
  9, 1, 2, 3, 4, 5, 6, 7, 8,
];

const LATIN_GLYPHS = ['', '●', '▲', '■', '★', '◆', '✚'];

interface IneqConstraint {
  a: number;
  b: number;
  dir: '<' | '>';
  orient: 'h' | 'v';
}

interface GridConfig {
  n: number;
  boxR: number;
  boxC: number;
  checkBoxes: boolean;
  checkDiags: boolean;
}

function getCandidates(
  board: number[],
  idx: number,
  cfg: GridConfig,
  ineqs: IneqConstraint[]
): number[] {
  const { n, boxR, boxC, checkBoxes, checkDiags } = cfg;
  const r = Math.floor(idx / n);
  const c = idx % n;
  const used = new Uint8Array(n + 1);

  for (let i = 0; i < n; i++) {
    used[board[r * n + i]] = 1;
    used[board[i * n + c]] = 1;
  }
  if (checkBoxes) {
    const br = Math.floor(r / boxR) * boxR;
    const bc = Math.floor(c / boxC) * boxC;
    for (let dr = 0; dr < boxR; dr++) {
      for (let dc = 0; dc < boxC; dc++) {
        used[board[(br + dr) * n + (bc + dc)]] = 1;
      }
    }
  }
  if (checkDiags) {
    if (r === c) {
      for (let i = 0; i < n; i++) used[board[i * n + i]] = 1;
    }
    if (r + c === n - 1) {
      for (let i = 0; i < n; i++) used[board[i * n + (n - 1 - i)]] = 1;
    }
  }

  const out: number[] = [];
  for (let v = 1; v <= n; v++) {
    if (used[v]) continue;
    let ok = true;
    for (const q of ineqs) {
      if (q.a === idx && board[q.b] !== 0) {
        if (q.dir === '<' ? !(v < board[q.b]) : !(v > board[q.b])) {
          ok = false;
          break;
        }
      } else if (q.b === idx && board[q.a] !== 0) {
        if (q.dir === '<' ? !(board[q.a] < v) : !(board[q.a] > v)) {
          ok = false;
          break;
        }
      }
    }
    if (ok) out.push(v);
  }
  return out;
}

function solveRandomBoard(rng: () => number, cfg: GridConfig): number[] {
  const { n } = cfg;
  if (n === 9) {
    // Fast permutation of canonical 9x9 Sudoku
    const perm = shuffle(rng, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    let grid = BASE_9X9.map((v) => perm[v - 1]);
    const rowOrder = shuffle(rng, [0, 1, 2]).flatMap((b) =>
      shuffle(rng, [0, 1, 2]).map((r) => b * 3 + r)
    );
    const colOrder = shuffle(rng, [0, 1, 2]).flatMap((b) =>
      shuffle(rng, [0, 1, 2]).map((c) => b * 3 + c)
    );
    const out = new Array<number>(81);
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        out[r * 9 + c] = grid[rowOrder[r] * 9 + colOrder[c]];
      }
    }
    return out;
  }

  // Fast MRV randomized backtracking for 4x4, 5x5, 6x6 (including X-Sudoku!)
  const board = new Array<number>(n * n).fill(0);
  const fill = (): boolean => {
    let bestIdx = -1;
    let bestCands: number[] | null = null;
    for (let i = 0; i < board.length; i++) {
      if (board[i] !== 0) continue;
      const cands = getCandidates(board, i, cfg, []);
      if (cands.length === 0) return false;
      if (bestCands === null || cands.length < bestCands.length) {
        bestIdx = i;
        bestCands = cands;
        if (cands.length === 1) break;
      }
    }
    if (bestIdx === -1) return true;
    for (const v of shuffle(rng, bestCands!)) {
      board[bestIdx] = v;
      if (fill()) return true;
      board[bestIdx] = 0;
    }
    return false;
  };
  fill();
  return board;
}

function countSolutions(
  board: number[],
  cfg: GridConfig,
  ineqs: IneqConstraint[],
  budget: { left: number }
): number {
  if (budget.left <= 0) return 2;
  budget.left--;

  let bestIdx = -1;
  let bestCands: number[] | null = null;
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== 0) continue;
    const cands = getCandidates(board, i, cfg, ineqs);
    if (cands.length === 0) return 0;
    if (bestCands === null || cands.length < bestCands.length) {
      bestIdx = i;
      bestCands = cands;
      if (cands.length === 1) break;
    }
  }
  if (bestIdx === -1) return 1;

  let total = 0;
  for (const v of bestCands!) {
    board[bestIdx] = v;
    total += countSolutions(board, cfg, ineqs, budget);
    board[bestIdx] = 0;
    if (total > 1) return total;
  }
  return total;
}

function generateGridPuzzle(seed: number, level: number, variant: string) {
  const rng = createRng(seed);
  const isX = variant === 'x-sudoku';
  const isLatin = variant === 'latin-symbol';
  const isFuto = variant === 'futoshiki';
  const isSumRow = variant === 'sum-row';

  // Escalate grid dimensions (rows & columns) as level increases!
  let n = 4;
  let boxR = 2;
  let boxC = 2;
  if (variant === 'sudoku4') {
    if (level <= 3) {
      n = 4; boxR = 2; boxC = 2;
    } else if (level <= 7) {
      n = 6; boxR = 2; boxC = 3;
    } else {
      n = 9; boxR = 3; boxC = 3;
    }
  } else if (isX) {
    if (level <= 3) {
      n = 4; boxR = 2; boxC = 2;
    } else {
      n = 6; boxR = 2; boxC = 3;
    }
  } else {
    // latin-symbol, futoshiki, sum-row: 4x4 -> 5x5 -> 6x6
    n = level <= 2 ? 4 : level <= 5 ? 5 : 6;
    boxR = 1;
    boxC = 1;
  }

  const cfg: GridConfig = {
    n,
    boxR,
    boxC,
    checkBoxes: !isLatin && !isFuto && !isSumRow,
    checkDiags: isX,
  };

  const solution = solveRandomBoard(rng, cfg);

  const ineqs: IneqConstraint[] = [];
  if (isFuto) {
    const allEdges: IneqConstraint[] = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n - 1; c++) {
        const a = r * n + c;
        const b = r * n + c + 1;
        allEdges.push({ a, b, dir: solution[a] < solution[b] ? '<' : '>', orient: 'h' });
      }
    }
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n; c++) {
        const a = r * n + c;
        const b = (r + 1) * n + c;
        allEdges.push({ a, b, dir: solution[a] < solution[b] ? '<' : '>', orient: 'v' });
      }
    }
    const edgeCount = Math.min(allEdges.length, n * 2 + Math.floor(level / 2));
    ineqs.push(...shuffle(rng, allEdges).slice(0, edgeCount));
  }

  const puzzle = [...solution];
  const desiredBlanks =
    n === 4
      ? Math.min(10, 3 + level * 2)
      : n === 5
        ? Math.min(13, 5 + level)
        : n === 6
          ? Math.min(18, 6 + level)
          : Math.min(36, 12 + (level - 7) * 3);

  const indices = shuffle(
    rng,
    Array.from({ length: n * n }, (_, i) => i)
  );
  let removed = 0;
  for (const idx of indices) {
    if (removed >= desiredBlanks) break;
    const backup = puzzle[idx];
    puzzle[idx] = 0;
    const budget = { left: n === 9 ? 160 : 400 };
    if (countSolutions([...puzzle], cfg, ineqs, budget) === 1) {
      removed++;
    } else {
      puzzle[idx] = backup;
    }
  }

  const editableIndices = puzzle
    .map((v, i) => (v === 0 ? i : -1))
    .filter((i) => i !== -1);

  const leftPairSums = isSumRow
    ? Array.from({ length: n }, (_, r) => solution[r * n] + solution[r * n + 1])
    : null;

  return { solution, puzzle, editableIndices, ineqs, cfg, isLatin, isFuto, isSumRow, leftPairSums };
}

export function MiniSudoku({
  seed,
  level,
  variant = 'sudoku4',
  isActive,
  onComplete,
}: GameProps) {
  const data = useMemo(() => generateGridPuzzle(seed, level, variant), [seed, level, variant]);
  const { n, boxR, boxC, checkBoxes, checkDiags } = data.cfg;

  const [board, setBoard] = useState<number[]>(data.puzzle);
  const [selected, setSelected] = useState<number>(data.editableIndices[0] ?? 0);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) startRef.current = Date.now();
  }, [isActive, done]);

  const handleSetDigit = (digit: number) => {
    if (done || !data.editableIndices.includes(selected)) return;
    sound.tap();
    const next = [...board];
    next[selected] = digit;
    setBoard(next);

    const nextEmpty = data.editableIndices.find((idx) => next[idx] === 0);
    if (nextEmpty !== undefined) {
      setSelected(nextEmpty);
      return;
    }

    const isPerfect = next.every((v, i) => v === data.solution[i]);
    if (isPerfect) {
      setDone(true);
      sound.correct();
      const timeMs = Math.max(400, Date.now() - startRef.current);
      onComplete({
        correct: true,
        score: 105 + level * 12,
        timeMs,
        detail: `${n}×${n} クリア（${(timeMs / 1000).toFixed(1)}秒）`,
      });
    } else {
      sound.wrong();
    }
  };

  const hasConflict = (idx: number, val: number): boolean => {
    if (val === 0) return false;
    const r = Math.floor(idx / n);
    const c = idx % n;
    for (let i = 0; i < n; i++) {
      if (i !== c && board[r * n + i] === val) return true;
      if (i !== r && board[i * n + c] === val) return true;
    }
    if (checkBoxes) {
      const br = Math.floor(r / boxR) * boxR;
      const bc = Math.floor(c / boxC) * boxC;
      for (let dr = 0; dr < boxR; dr++) {
        for (let dc = 0; dc < boxC; dc++) {
          const ni = (br + dr) * n + (bc + dc);
          if (ni !== idx && board[ni] === val) return true;
        }
      }
    }
    if (checkDiags) {
      if (r === c) {
        for (let i = 0; i < n; i++) if (i * n + i !== idx && board[i * n + i] === val) return true;
      }
      if (r + c === n - 1) {
        for (let i = 0; i < n; i++)
          if (i * n + (n - 1 - i) !== idx && board[i * n + (n - 1 - i)] === val) return true;
      }
    }
    for (const q of data.ineqs) {
      if (q.a === idx && board[q.b] !== 0) {
        if (q.dir === '<' ? !(val < board[q.b]) : !(val > board[q.b])) return true;
      }
      if (q.b === idx && board[q.a] !== 0) {
        if (q.dir === '<' ? !(board[q.a] < val) : !(board[q.a] > val)) return true;
      }
    }
    return false;
  };

  const formatVal = (v: number) => (v === 0 ? '' : data.isLatin ? LATIN_GLYPHS[v] : String(v));

  return (
    <div className="game-stage">
      <div className="pill-banner">
        {data.isSumRow && data.leftPairSums
          ? `左2マスの和：${data.leftPairSums.map((s, r) => `${r + 1}行=${s}`).join(' / ')}`
          : (
            <>
              {n}×{n} 盤面（残り空欄 <strong className="mono">{board.filter((v) => v === 0).length}</strong>）
            </>
          )}
      </div>

      <div
        className={`sudoku-grid size-${n} ${data.isFuto ? 'is-futoshiki' : ''}`}
        style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
      >
        {board.map((val, idx) => {
          const isEditable = data.editableIndices.includes(idx);
          const r = Math.floor(idx / n);
          const c = idx % n;
          const isDiag = checkDiags && (r === c || r + c === n - 1);
          const conflict = hasConflict(idx, val);
          const rightIneq = data.ineqs.find((q) => q.orient === 'h' && q.a === idx);
          const downIneq = data.ineqs.find((q) => q.orient === 'v' && q.a === idx);

          let cls = 'sudoku-cell mono';
          if (isEditable) cls += ' is-editable';
          if (isDiag) cls += ' is-diag';
          if (isEditable && selected === idx && !done) cls += ' is-selected';
          if (conflict) cls += ' is-conflict';
          if (done && isEditable) cls += ' is-correct';
          if (checkBoxes && (c + 1) % boxC === 0 && c < n - 1) cls += ' box-right';
          if (checkBoxes && (r + 1) % boxR === 0 && r < n - 1) cls += ' box-bottom';

          return (
            <div key={idx} className="sudoku-cell-wrap">
              <button
                type="button"
                className={cls}
                disabled={!isEditable || done}
                onClick={() => setSelected(idx)}
              >
                {formatVal(val)}
              </button>
              {rightIneq && <span className="futo-sign is-right">{rightIneq.dir}</span>}
              {downIneq && (
                <span className="futo-sign is-down">{downIneq.dir === '<' ? '∧' : '∨'}</span>
              )}
            </div>
          );
        })}
      </div>

      <div className={`number-tray ${n >= 6 ? 'is-compact' : ''}`}>
        {Array.from({ length: n }, (_, i) => i + 1).map((d) => (
          <button
            key={d}
            type="button"
            className="tray-btn mono"
            disabled={done}
            onClick={() => handleSetDigit(d)}
          >
            {data.isLatin ? LATIN_GLYPHS[d] : d}
          </button>
        ))}
      </div>
    </div>
  );
}
