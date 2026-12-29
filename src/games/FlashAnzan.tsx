import { useEffect, useMemo, useRef, useState } from 'react';
import { createRng, pickOne, randInt, shuffle } from '../engine/random';
import { sound } from '../engine/sound';
import type { GameProps } from '../types/game';

export function FlashAnzan({ seed, level, variant = 'add', onComplete }: GameProps) {
  const isAddSub = variant === 'addsub';
  const isMax = variant === 'max';

  const puzzle = useMemo(() => {
    const rng = createRng(seed);
    const count = 3 + Math.floor(level / 2) + (isMax ? 2 : 0);
    const maxVal = isMax
      ? Math.round(30 + level * 22)
      : Math.round(7 + level * 6 + Math.max(0, level - 8) * 10);
    const numbers: number[] = [];
    let running = 0;

    for (let i = 0; i < count; i++) {
      let n = randInt(rng, isMax ? 10 : 2, maxVal);
      if (isAddSub && i > 0 && running > 6 && rng() < 0.42) {
        const sub = randInt(rng, 2, Math.min(maxVal, running - 1));
        n = -sub;
      } else if (i > 0 && n === numbers[i - 1]) {
        n = ((n + 3) % maxVal) + 2;
      }
      running += n;
      numbers.push(n);
    }

    const answer = isMax ? Math.max(...numbers) : running;
    const intervalMs = Math.max(240, Math.round((isMax ? 680 : 880) - level * 40));
    const distractors = new Set<number>([answer]);
    if (isMax) {
      const sorted = [...new Set(numbers)].sort((a, b) => b - a);
      for (const v of sorted) {
        if (distractors.size < 4) distractors.add(v);
      }
    }
    const offsets = [-10, -3, -2, -1, 1, 2, 3, 10, -5, 5, -20, 20];
    while (distractors.size < 4) {
      const cand = answer + pickOne(rng, offsets);
      if (cand > 0) distractors.add(cand);
    }
    return {
      numbers,
      answer,
      intervalMs,
      choices: shuffle(rng, Array.from(distractors)),
    };
  }, [seed, level, isAddSub, isMax]);

  const [phase, setPhase] = useState<'ready' | 'flashing' | 'answering' | 'done'>('ready');
  const [flashIndex, setFlashIndex] = useState(-1);
  const [blinkGap, setBlinkGap] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [replayCount, setReplayCount] = useState(0);
  const startRef = useRef<number>(Date.now());

  const handleStart = () => {
    if (phase !== 'ready') return;
    sound.tap();
    setFlashIndex(0);
    setPhase('flashing');
  };

  useEffect(() => {
    if (phase !== 'flashing') return;
    if (flashIndex < 0 || flashIndex >= puzzle.numbers.length) {
      setPhase('answering');
      startRef.current = Date.now();
      return;
    }

    setBlinkGap(false);
    sound.flash(flashIndex);
    const showDuration = Math.floor(puzzle.intervalMs * 0.78);
    const gapTimer = window.setTimeout(() => setBlinkGap(true), showDuration);
    const nextTimer = window.setTimeout(() => {
      setFlashIndex((idx) => idx + 1);
    }, puzzle.intervalMs);

    return () => {
      window.clearTimeout(gapTimer);
      window.clearTimeout(nextTimer);
    };
  }, [phase, flashIndex, puzzle.intervalMs, puzzle.numbers.length]);

  const handleReplay = () => {
    if (phase === 'done') return;
    setReplayCount((c) => c + 1);
    setFlashIndex(0);
    setPhase('flashing');
  };

  const handlePick = (val: number) => {
    if (phase !== 'answering') return;
    setPicked(val);
    setPhase('done');
    const correct = val === puzzle.answer;
    if (correct) sound.correct();
    else sound.wrong();

    const timeMs = Math.max(250, Date.now() - startRef.current);
    const expr = puzzle.numbers
      .map((n, i) => (i === 0 ? `${n}` : n >= 0 ? `+ ${n}` : `− ${Math.abs(n)}`))
      .join(' ');
    onComplete({
      correct,
      score: correct ? Math.max(60, 100 + level * 12 - replayCount * 20) : 0,
      timeMs,
      detail: isMax ? `最大値は ${puzzle.answer}（表示: ${puzzle.numbers.join(', ')}）` : `${expr} = ${puzzle.answer}`,
    });
  };

  const shownNum = puzzle.numbers[flashIndex];
  const displayFlash =
    shownNum === undefined
      ? ''
      : isAddSub && flashIndex > 0
        ? shownNum >= 0
          ? `+${shownNum}`
          : `−${Math.abs(shownNum)}`
        : `${shownNum}`;

  return (
    <div className="game-stage">
      <div className="flash-box">
        {phase === 'ready' && (
          <div className="flash-ready">
            <div className="flash-q-title">
              {isMax ? '最大値を見抜く' : isAddSub ? '符号を見て合計する' : '光る数字をすべて足す'}
            </div>
            <div className="flash-q-sub mono">
              {puzzle.numbers.length}口 / {(puzzle.intervalMs / 1000).toFixed(2)}秒間隔
            </div>
            <button type="button" className="primary-action-btn flash-start-btn" onClick={handleStart}>
              スタート
            </button>
          </div>
        )}
        {phase === 'flashing' && (
          <div className={`flash-number mono ${blinkGap ? 'is-gap' : ''}`}>
            {displayFlash}
          </div>
        )}
        {(phase === 'answering' || phase === 'done') && (
          <div className="flash-question">
            <div className="flash-q-title">
              {isMax ? '最大値はいくつ？' : isAddSub ? '最終合計はいくつ？' : '合計はいくつ？'}
            </div>
            <div className="flash-q-sub">
              {puzzle.numbers.length}口 / {(puzzle.intervalMs / 1000).toFixed(2)}秒間隔
            </div>
            {phase === 'answering' && (
              <button type="button" className="mini-ghost-btn" onClick={handleReplay}>
                もう一度見る
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flash-progress">
        {puzzle.numbers.map((_, i) => (
          <span
            key={i}
            className={`round-dot ${
              phase === 'answering' || phase === 'done' || i < flashIndex
                ? 'done'
                : i === flashIndex && phase === 'flashing'
                  ? 'current'
                  : ''
            }`}
          />
        ))}
      </div>

      <div className="choice-grid cols-2">
        {puzzle.choices.map((c) => {
          let cls = 'choice-btn mono';
          if (phase === 'done') {
            if (c === puzzle.answer) cls += ' is-correct';
            else if (c === picked) cls += ' is-wrong';
          }
          return (
            <button
              key={c}
              type="button"
              className={cls}
              disabled={phase !== 'answering'}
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
