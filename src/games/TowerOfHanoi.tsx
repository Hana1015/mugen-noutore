import { useEffect, useMemo, useRef, useState } from 'react';
import { createRng, pickOne, randInt } from '../engine/random';
import { sound } from '../engine/sound';
import type { GameProps } from '../types/game';

const DISK_COLORS = ['#f59e0b', '#06b6d4', '#8b5cf6', '#10b981', '#ec4899', '#3b82f6', '#ef4444'];
const PEG_NAMES = ['左', '中', '右'];

function decodePegs(code: number, diskCount: number): number[][] {
  const pegs: number[][] = [[], [], []];
  let rem = code;
  const pos = new Array<number>(diskCount);
  for (let d = 0; d < diskCount; d++) {
    pos[d] = rem % 3;
    rem = Math.floor(rem / 3);
  }
  // Push largest disks first so smallest sits on top
  for (let d = diskCount - 1; d >= 0; d--) {
    pegs[pos[d]].push(d + 1);
  }
  return pegs;
}

function generateHanoiPuzzle(seed: number, level: number) {
  const rng = createRng(seed);
  // Scales disk count smoothly with level: Lv1-2=3, Lv3-4=4, Lv5-6=5, Lv7-9=6, Lv10+=7
  const diskCount = Math.min(7, 3 + Math.floor((Math.max(1, level) - 1) / 2));
  const goalPeg = randInt(rng, 0, 2);

  // Exact BFS on the 3^diskCount Hanoi state graph (<= 2187 states -> <2ms)
  const totalStates = 3 ** diskCount;
  const pow3 = Array.from({ length: diskCount }, (_, i) => 3 ** i);
  let goalCode = 0;
  for (let d = 0; d < diskCount; d++) goalCode += goalPeg * pow3[d];

  const dist = new Int16Array(totalStates).fill(-1);
  const queue = new Int32Array(totalStates);
  let head = 0;
  let tail = 0;
  dist[goalCode] = 0;
  queue[tail++] = goalCode;

  const topDisk = [-1, -1, -1];
  while (head < tail) {
    const cur = queue[head++];
    const curD = dist[cur];

    // Find top (smallest index) disk on each peg
    topDisk[0] = -1;
    topDisk[1] = -1;
    topDisk[2] = -1;
    let rem = cur;
    for (let d = 0; d < diskCount; d++) {
      const p = rem % 3;
      rem = Math.floor(rem / 3);
      if (topDisk[p] === -1) topDisk[p] = d;
    }

    for (let from = 0; from < 3; from++) {
      const d = topDisk[from];
      if (d === -1) continue;
      for (let to = 0; to < 3; to++) {
        if (to === from) continue;
        if (topDisk[to] === -1 || topDisk[to] > d) {
          const next = cur + (to - from) * pow3[d];
          if (dist[next] === -1) {
            dist[next] = curD + 1;
            queue[tail++] = next;
          }
        }
      }
    }
  }

  let maxD = 0;
  for (let i = 0; i < totalStates; i++) if (dist[i] > maxD) maxD = dist[i];

  // Target exact optimal move distance scaled by level
  const minWanted = Math.min(maxD, Math.max(3, 2 + level * 2));
  const maxWanted = Math.min(maxD, Math.max(minWanted + 2, 4 + level * 3));

  const scatteredCandidates: number[] = [];
  const allCandidates: number[] = [];

  for (let s = 0; s < totalStates; s++) {
    const d = dist[s];
    if (d >= minWanted && d <= maxWanted) {
      allCandidates.push(s);
      // Prefer scattered starting states (disks spread across >= 2 pegs) for rich variety
      let rem = s;
      let mask = 0;
      for (let k = 0; k < diskCount; k++) {
        mask |= 1 << (rem % 3);
        rem = Math.floor(rem / 3);
      }
      if (mask !== 1 && mask !== 2 && mask !== 4) {
        scatteredCandidates.push(s);
      }
    }
  }

  const pool =
    scatteredCandidates.length > 0
      ? scatteredCandidates
      : allCandidates.length > 0
        ? allCandidates
        : [totalStates - 1 - goalCode];

  const startCode = pickOne(rng, pool);
  return {
    diskCount,
    goalPeg,
    minMoves: dist[startCode],
    initialPegs: decodePegs(startCode, diskCount),
  };
}

export function TowerOfHanoi({ seed, level, isActive, onComplete }: GameProps) {
  const puzzle = useMemo(() => generateHanoiPuzzle(seed, level), [seed, level]);

  const [pegs, setPegs] = useState<number[][]>(puzzle.initialPegs);
  const [selectedPeg, setSelectedPeg] = useState<number | null>(null);
  const [moves, setMoves] = useState(0);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && !done) {
      startRef.current = Date.now();
    }
  }, [isActive, done]);

  const handlePegClick = (pegIdx: number) => {
    if (done) return;
    setErrorMsg(null);

    if (selectedPeg === null) {
      if (pegs[pegIdx].length === 0) return;
      sound.tap();
      setSelectedPeg(pegIdx);
      return;
    }

    if (selectedPeg === pegIdx) {
      setSelectedPeg(null);
      return;
    }

    const fromStack = pegs[selectedPeg];
    const toStack = pegs[pegIdx];
    const movingDisk = fromStack[fromStack.length - 1];
    const topTarget = toStack[toStack.length - 1];

    if (topTarget !== undefined && topTarget < movingDisk) {
      sound.wrong();
      setErrorMsg('小さい円盤の上に大きい円盤は置けません');
      setSelectedPeg(null);
      return;
    }

    const nextPegs = pegs.map((stack, i) => {
      if (i === selectedPeg) return stack.slice(0, -1);
      if (i === pegIdx) return [...stack, movingDisk];
      return stack;
    });

    const nextMoves = moves + 1;
    setPegs(nextPegs);
    setMoves(nextMoves);
    setSelectedPeg(null);

    if (nextPegs[puzzle.goalPeg].length === puzzle.diskCount) {
      setDone(true);
      sound.correct();
      const timeMs = Math.max(500, Date.now() - startRef.current);
      const optimalBonus = nextMoves <= puzzle.minMoves ? 35 : 0;
      onComplete({
        correct: true,
        score: 100 + level * 10 + optimalBonus,
        timeMs,
        detail: `${nextMoves}手で移設完了（最短 ${puzzle.minMoves}手 / 円盤${puzzle.diskCount}枚）`,
      });
    } else {
      sound.flash(movingDisk);
    }
  };

  const handleReset = () => {
    if (done) return;
    sound.tap();
    setPegs(puzzle.initialPegs);
    setSelectedPeg(null);
    setMoves(0);
    setErrorMsg(null);
  };

  return (
    <div className="game-stage">
      <div className={`pill-banner ${errorMsg ? 'is-danger' : ''}`}>
        {errorMsg ??
          `円盤${puzzle.diskCount}枚 · 手数 ${moves}（最短 ${puzzle.minMoves}手）— すべて「${PEG_NAMES[puzzle.goalPeg]}」へ`}
      </div>

      <div className="hanoi-board">
        {pegs.map((stack, pegIdx) => {
          const isSelected = selectedPeg === pegIdx;
          const isGoal = pegIdx === puzzle.goalPeg;
          return (
            <button
              key={pegIdx}
              type="button"
              className={`hanoi-peg ${isSelected ? 'is-selected' : ''} ${isGoal ? 'is-goal' : ''}`}
              disabled={done}
              onClick={() => handlePegClick(pegIdx)}
            >
              <div className="peg-pole" />
              <div className="peg-disks">
                {stack.map((diskSize, idx) => {
                  const isTop = idx === stack.length - 1;
                  const widthPct = 26 + (diskSize / puzzle.diskCount) * 66;
                  return (
                    <div
                      key={diskSize}
                      className={`hanoi-disk ${isSelected && isTop ? 'is-lifted' : ''}`}
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: DISK_COLORS[(diskSize - 1) % DISK_COLORS.length],
                      }}
                    />
                  );
                })}
              </div>
              <div className="peg-base">
                {isGoal ? `${PEG_NAMES[pegIdx]}（ゴール）` : PEG_NAMES[pegIdx]}
              </div>
            </button>
          );
        })}
      </div>

      <div className="inline-actions">
        <button
          type="button"
          className="mini-ghost-btn"
          disabled={done || moves === 0}
          onClick={handleReset}
        >
          初期配置に戻す
        </button>
      </div>
    </div>
  );
}
