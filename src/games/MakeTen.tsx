import { useEffect, useMemo, useRef, useState } from 'react';
import { createRng, pickOne, randInt, shuffle } from '../engine/random';
import { sound } from '../engine/sound';
import type { GameProps } from '../types/game';

type Op = '+' | '-' | '×' | '÷';

interface Tile {
  id: number;
  value: number;
}

function applyOp(a: number, b: number, op: Op): number | null {
  if (op === '+') return a + b;
  if (op === '-') return a - b >= 0 ? a - b : null;
  if (op === '×') return a * b;
  if (op === '÷') return b !== 0 && a % b === 0 ? a / b : null;
  return null;
}

function generateMakeTarget(seed: number, level: number, variant: string) {
  const rng = createRng(seed);
  const tileCount = variant === 'countdown' ? (level <= 4 ? 4 : 5) : level <= 3 ? 3 : 4;
  const fixedTarget = variant === 'ten' ? 10 : variant === 'twentyfour' ? 24 : null;
  const minTarget = fixedTarget ?? 15 + level * 8;
  const maxTarget = fixedTarget ?? 35 + level * 18;

  for (let attempt = 0; attempt < 320; attempt++) {
    const maxTile = variant === 'countdown' ? 10 + Math.min(25, level * 2) : level <= 4 ? 9 : 12;
    const nums = Array.from({ length: tileCount }, () => randInt(rng, 2, maxTile));
    const working = [...nums];
    const steps: string[] = [];
    const ops: Op[] = ['+', '-', '×'];
    let valid = true;

    while (working.length > 1) {
      const i = randInt(rng, 0, working.length - 1);
      const a = working.splice(i, 1)[0];
      const j = randInt(rng, 0, working.length - 1);
      const b = working.splice(j, 1)[0];
      const op = pickOne(rng, ops);
      const hi = Math.max(a, b);
      const lo = Math.min(a, b);
      const res = applyOp(hi, lo, op);
      if (res === null || res <= 0 || res > Math.max(120, maxTarget * 2)) {
        valid = false;
        break;
      }
      steps.push(`${hi}${op}${lo}=${res}`);
      working.push(res);
    }

    if (valid && working[0] >= minTarget && working[0] <= maxTarget) {
      return {
        initial: shuffle(rng, nums),
        target: working[0],
        hint: steps.join(' → '),
      };
    }
  }

  if (variant === 'twentyfour') {
    return { initial: [3, 4, 6, 2], target: 24, hint: '4×6=24' };
  }
  return { initial: [3, 4, 6], target: 10, hint: '4+6=10' };
}

export function MakeTen({ seed, level, variant = 'ten', isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => generateMakeTarget(seed, level, variant), [seed, level, variant]);
  const initialTiles = useMemo(
    () => puzzle.initial.map((value, idx) => ({ id: idx + 1, value })),
    [puzzle.initial]
  );

  const [history, setHistory] = useState<Tile[][]>([initialTiles]);
  const [firstId, setFirstId] = useState<number | null>(null);
  const [selectedOp, setSelectedOp] = useState<Op | null>(null);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState<string>('数字 → 演算子 → 数字 の順にタップ');
  const nextIdRef = useRef(100);
  const startRef = useRef<number>(Date.now());

  const tiles = history[history.length - 1];

  useEffect(() => {
    if (isActive && !done) {
      startRef.current = Date.now();
    }
  }, [isActive, done]);

  const handleTileClick = (tile: Tile) => {
    if (done) return;
    sound.tap();

    if (firstId === null) {
      setFirstId(tile.id);
      setMessage(`${tile.value} を選択中 — 演算子を選ぼう`);
      return;
    }

    if (firstId === tile.id) {
      setFirstId(null);
      setSelectedOp(null);
      setMessage('数字 → 演算子 → 数字 の順にタップ');
      return;
    }

    if (selectedOp === null) {
      setFirstId(tile.id);
      setMessage(`${tile.value} を選択中 — 演算子を選ぼう`);
      return;
    }

    const firstTile = tiles.find((t) => t.id === firstId);
    if (!firstTile) return;

    const val = applyOp(firstTile.value, tile.value, selectedOp);
    if (val === null) {
      sound.wrong();
      setMessage('割り切れないか負の数になります');
      return;
    }

    const newTile: Tile = { id: nextIdRef.current++, value: val };
    const nextTiles = [
      ...tiles.filter((t) => t.id !== firstTile.id && t.id !== tile.id),
      newTile,
    ];
    setHistory((h) => [...h, nextTiles]);
    setFirstId(null);
    setSelectedOp(null);

    if (val === puzzle.target) {
      setDone(true);
      sound.correct();
      const timeMs = Math.max(400, Date.now() - startRef.current);
      setMessage(`目標の ${puzzle.target} を達成！`);
      onComplete({
        correct: true,
        score: 110 + level * 12,
        timeMs,
        detail: `目標 ${puzzle.target} を構築`,
      });
    } else if (nextTiles.length === 1) {
      setMessage(`${val} になりました — 「もどす」でやり直せます`);
    } else {
      setMessage(`${firstTile.value} ${selectedOp} ${tile.value} = ${val}`);
    }
  };

  const handleOpClick = (op: Op) => {
    if (done || firstId === null) return;
    sound.tap();
    setSelectedOp(op);
    const t = tiles.find((x) => x.id === firstId);
    setMessage(`${t?.value ?? ''} ${op} ? — 2つ目の数字を選ぼう`);
  };

  const handleUndo = () => {
    if (done || history.length <= 1) return;
    sound.tap();
    setHistory((h) => h.slice(0, -1));
    setFirstId(null);
    setSelectedOp(null);
    setMessage('1手戻しました');
  };

  const handleGiveUp = () => {
    if (done) return;
    setDone(true);
    sound.wrong();
    onComplete({
      correct: false,
      score: 15,
      timeMs: Math.max(400, Date.now() - startRef.current),
      detail: `一例: ${puzzle.hint}`,
    });
  };

  return (
    <div className="game-stage">
      <div className="target-badge">
        <span>目標</span>
        <strong className="mono">{puzzle.target}</strong>
      </div>

      <div className="digits-row">
        {tiles.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`digit-tile mono ${firstId === t.id ? 'is-selected' : ''} ${
              done && t.value === puzzle.target ? 'is-correct' : ''
            }`}
            disabled={done}
            onClick={() => handleTileClick(t)}
          >
            {t.value}
          </button>
        ))}
      </div>

      <div className="ops-row">
        {(['+', '-', '×', '÷'] as Op[]).map((op) => (
          <button
            key={op}
            type="button"
            className={`op-btn mono ${selectedOp === op ? 'is-selected' : ''}`}
            disabled={done || firstId === null}
            onClick={() => handleOpClick(op)}
          >
            {op}
          </button>
        ))}
      </div>

      <div className="sub-status">{message}</div>

      <div className="inline-actions">
        <button
          type="button"
          className="mini-ghost-btn"
          disabled={done || history.length <= 1}
          onClick={handleUndo}
        >
          1手もどす
        </button>
        <button
          type="button"
          className="mini-ghost-btn"
          disabled={done}
          onClick={handleGiveUp}
        >
          答えを見る
        </button>
      </div>
    </div>
  );
}
