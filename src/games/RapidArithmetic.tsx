import { useEffect, useMemo, useRef, useState } from 'react';
import { createRng, pickOne, randInt, shuffle } from '../engine/random';
import { sound } from '../engine/sound';
import type { GameProps } from '../types/game';

interface Question {
  prompt: string;
  subPrompt?: string;
  answer: string;
  choices: string[];
  cols?: 2 | 3;
}

function makeNumChoices(
  rng: () => number,
  answer: number,
  suffix = '',
  allowNegative = false
): string[] {
  const set = new Set<number>([answer]);
  const scale = Math.max(1, Math.floor(Math.abs(answer) / 25));
  const deltas = [-10, -3, -2, -1, 1, 2, 3, 10, -5, 5, -scale * 2, scale * 2, -scale * 5, scale * 5];
  let guard = 0;
  while (set.size < 4 && guard < 100) {
    guard++;
    const cand = answer + pickOne(rng, deltas);
    if ((allowNegative || cand >= 0) && cand !== answer) set.add(cand);
  }
  while (set.size < 4) set.add(answer + set.size + 1);
  return shuffle(rng, Array.from(set)).map((n) => `${n}${suffix}`);
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

function isPrime(n: number): boolean {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) {
    if (n % d === 0) return false;
  }
  return true;
}

function toRoman(num: number): string {
  const pairs: [number, string][] = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
    [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let n = num;
  let out = '';
  for (const [v, sym] of pairs) {
    while (n >= v) {
      out += sym;
      n -= v;
    }
  }
  return out;
}

function factorize(n: number): number[] {
  const res: number[] = [];
  let x = n;
  for (let d = 2; d * d <= x; d++) {
    while (x % d === 0) {
      res.push(d);
      x /= d;
    }
  }
  if (x > 1) res.push(x);
  return res;
}

function buildQuestion(seed: number, level: number, variant: string): Question {
  const rng = createRng(seed);
  const lv = Math.max(1, level);

  if (variant === 'muldiv') {
    if (rng() < 0.55) {
      const a = randInt(rng, 3, 7 + lv * 2);
      const b = randInt(rng, 3, 6 + Math.floor(lv * 1.4));
      const ans = a * b;
      return { prompt: `${a} × ${b} = ?`, answer: `${ans}`, choices: makeNumChoices(rng, ans) };
    }
    const b = randInt(rng, 2, 8 + lv);
    const ans = randInt(rng, 3, 8 + lv * 2);
    return { prompt: `${b * ans} ÷ ${b} = ?`, answer: `${ans}`, choices: makeNumChoices(rng, ans) };
  }

  if (variant === 'missing') {
    const ops = lv <= 2 ? ['+', '-'] : ['+', '-', '×', '÷'];
    const op = pickOne(rng, ops);
    let a = 0, b = 0, res = 0;
    if (op === '+') {
      const max = 16 + lv * 10;
      a = randInt(rng, 3, max); b = randInt(rng, 3, max); res = a + b;
    } else if (op === '-') {
      const max = 20 + lv * 12;
      a = randInt(rng, 10, max); b = randInt(rng, 2, a - 1); res = a - b;
    } else if (op === '×') {
      a = randInt(rng, 3, 7 + lv); b = randInt(rng, 3, 6 + lv); res = a * b;
    } else {
      b = randInt(rng, 2, 7 + lv); res = randInt(rng, 2, 7 + lv); a = b * res;
    }
    const hideFirst = rng() < 0.5;
    const prompt = hideFirst ? `? ${op} ${b} = ${res}` : `${a} ${op} ? = ${res}`;
    const ans = hideFirst ? a : b;
    return { prompt, answer: `${ans}`, choices: makeNumChoices(rng, ans) };
  }

  if (variant === 'three-term') {
    const mode = randInt(rng, 0, 2);
    if (mode === 0) {
      const a = randInt(rng, 2, 6 + lv * 3);
      const b = randInt(rng, 2, 5 + lv);
      const c = randInt(rng, 2, 5 + Math.floor(lv / 2));
      const ans = a + b * c;
      return { prompt: `${a} + ${b} × ${c}`, answer: `${ans}`, choices: makeNumChoices(rng, ans) };
    }
    if (mode === 1) {
      const a = randInt(rng, 2, 5 + lv);
      const b = randInt(rng, 2, 5 + lv);
      const c = randInt(rng, 2, 4 + Math.floor(lv / 2));
      const ans = (a + b) * c;
      return { prompt: `(${a} + ${b}) × ${c}`, answer: `${ans}`, choices: makeNumChoices(rng, ans) };
    }
    const a = randInt(rng, 4, 8 + lv);
    const b = randInt(rng, 2, 5 + Math.floor(lv / 2));
    const c = randInt(rng, 1, a * b - 1);
    const ans = a * b - c;
    return { prompt: `${a} × ${b} − ${c}`, answer: `${ans}`, choices: makeNumChoices(rng, ans) };
  }

  if (variant === 'compare') {
    const makeSide = () => {
      if (rng() < 0.5) {
        const a = randInt(rng, 4, 12 + lv * 4);
        const b = randInt(rng, 3, 12 + lv * 4);
        return { text: `${a} + ${b}`, val: a + b };
      }
      const a = randInt(rng, 3, 6 + lv);
      const b = randInt(rng, 3, 5 + lv);
      return { text: `${a} × ${b}`, val: a * b };
    };
    const left = makeSide();
    let right = makeSide();
    if (rng() < 0.22) {
      const d = randInt(rng, 2, Math.max(3, left.val - 2));
      right = { text: `${left.val - d} + ${d}`, val: left.val };
    }
    const answer = left.val > right.val ? '左が大きい' : left.val < right.val ? '右が大きい' : '同じ';
    return { prompt: `${left.text}  vs  ${right.text}`, answer, choices: ['左が大きい', '同じ', '右が大きい'], cols: 3 };
  }

  if (variant === 'percent') {
    const pcts = lv <= 2 ? [10, 20, 25, 50] : [5, 10, 15, 20, 25, 30, 35, 40, 45];
    const pct = pickOne(rng, pcts);
    const baseUnit = pct % 10 === 0 ? 10 : 20;
    const base = randInt(rng, 2, 6 + lv * 2) * baseUnit * 10;
    const isDiscount = rng() < 0.6;
    const ans = isDiscount ? Math.round((base * (100 - pct)) / 100) : Math.round((base * pct) / 100);
    return {
      prompt: isDiscount ? `${base}円の ${pct}%引き` : `${base}円の ${pct}%`,
      answer: `${ans}円`,
      choices: makeNumChoices(rng, ans, '円'),
    };
  }

  if (variant === 'gcd-lcm') {
    if (rng() < 0.55) {
      const g = randInt(rng, 2, 4 + lv * 2);
      const p = randInt(rng, 2, 5 + Math.floor(lv / 2));
      let q = randInt(rng, 2, 6 + Math.floor(lv / 2));
      while (gcd(p, q) !== 1) q++;
      return { prompt: `最大公約数(${g * p}, ${g * q})`, answer: `${g}`, choices: makeNumChoices(rng, g) };
    }
    const a = randInt(rng, 3, 6 + lv);
    let b = randInt(rng, 3, 7 + lv);
    if (a === b) b += 2;
    const lcm = (a * b) / gcd(a, b);
    return { prompt: `最小公倍数(${a}, ${b})`, answer: `${lcm}`, choices: makeNumChoices(rng, lcm) };
  }

  if (variant === 'prime') {
    const lo = 7 + (lv - 1) * 10;
    const hi = lo + 32 + lv * 5;
    const primes: number[] = [];
    const composites: number[] = [];
    for (let n = lo; n <= hi; n++) {
      if (n % 2 === 0 && n > 2) continue;
      if (isPrime(n)) primes.push(n);
      else composites.push(n);
    }
    const ans = pickOne(rng, primes.length > 0 ? primes : [17, 19, 23, 29]);
    const compPool = shuffle(rng, composites.length >= 3 ? composites : [15, 21, 27, 33, 39]).slice(0, 3);
    return {
      prompt: '素数を1つ選べ',
      subPrompt: '1と自分自身以外で割り切れない数',
      answer: `${ans}`,
      choices: shuffle(rng, [ans, ...compPool]).map(String),
    };
  }

  if (variant === 'binary') {
    const bits = Math.min(11, 4 + Math.floor((lv - 1) / 2));
    const ans = randInt(rng, Math.max(3, 1 << (bits - 1)), (1 << bits) - 1);
    return {
      prompt: `${ans.toString(2).padStart(bits, '0')}₂ = ?`,
      subPrompt: '2進数を10進数に変換',
      answer: `${ans}`,
      choices: makeNumChoices(rng, ans),
    };
  }

  if (variant === 'dec-to-bin') {
    const bits = Math.min(9, 4 + Math.floor((lv - 1) / 2));
    const val = randInt(rng, Math.max(5, 1 << (bits - 1)), (1 << bits) - 1);
    const ans = val.toString(2).padStart(bits, '0');
    const opts = new Set<string>([ans]);
    while (opts.size < 4) {
      const bit = randInt(rng, 0, bits - 1);
      const flipped = val ^ (1 << bit);
      if (flipped !== val) opts.add(flipped.toString(2).padStart(bits, '0'));
    }
    return {
      prompt: `${val}₁₀ → 2進数`,
      subPrompt: '10進数を2進数に変換',
      answer: ans,
      choices: shuffle(rng, Array.from(opts)),
    };
  }

  if (variant === 'hex') {
    const maxV = Math.min(4095, 24 + lv * 36);
    const ans = randInt(rng, 10 + lv * 3, maxV);
    const hex = ans.toString(16).toUpperCase();
    return {
      prompt: `0x${hex} = ?`,
      subPrompt: '16進数（A=10..F=15）を10進数に変換',
      answer: `${ans}`,
      choices: makeNumChoices(rng, ans),
    };
  }

  if (variant === 'clock-angle') {
    const hour = randInt(rng, 1, 12);
    const minutePool = lv <= 2 ? [0, 30] : lv <= 5 ? [0, 15, 30, 45] : [0, 10, 15, 20, 30, 40, 45, 50];
    const min = pickOne(rng, minutePool);
    const raw = Math.abs(((hour % 12) * 30 + min * 0.5) - min * 6);
    const ans = Math.round(Math.min(raw, 360 - raw));
    const set = new Set<number>([ans]);
    const offsets = [-30, -15, 15, 30, 45, -45, 60];
    while (set.size < 4) {
      const c = ans + pickOne(rng, offsets);
      if (c >= 0 && c <= 180) set.add(c);
    }
    return {
      prompt: `${hour}:${String(min).padStart(2, '0')} の針の角度`,
      subPrompt: '短針と長針の小さい方の角度',
      answer: `${ans}°`,
      choices: shuffle(rng, Array.from(set)).map((d) => `${d}°`),
    };
  }

  if (variant === 'tsurukame') {
    const maxHeads = 6 + lv * 3;
    const crane = randInt(rng, 2, Math.max(3, Math.floor(maxHeads * 0.7)));
    const turtle = randInt(rng, 2, Math.max(3, maxHeads - crane + 2));
    return {
      prompt: `頭 ${crane + turtle} ／ 足 ${crane * 2 + turtle * 4}本`,
      subPrompt: '鶴(2本足)と亀(4本足) — 鶴は何羽？',
      answer: `${crane}羽`,
      choices: makeNumChoices(rng, crane, '羽'),
    };
  }

  if (variant === 'modulo') {
    const mod = randInt(rng, 3, 7 + Math.min(18, lv * 2));
    const dividend = randInt(rng, mod * 2 + 1, mod * (5 + lv * 2));
    const ans = dividend % mod;
    const set = new Set<number>([ans]);
    while (set.size < 4) {
      const c = randInt(rng, 0, Math.max(3, mod - 1));
      set.add(c);
    }
    return {
      prompt: `${dividend} mod ${mod} = ?`,
      subPrompt: `${dividend} を ${mod} で割った余り`,
      answer: `${ans}`,
      choices: shuffle(rng, Array.from(set)).map(String),
    };
  }

  if (variant === 'power-root') {
    const mode = rng() < 0.5 ? 'sq' : 'sqrt';
    const base = randInt(rng, 3 + Math.floor(lv / 2), 11 + lv * 2);
    if (mode === 'sq') {
      const ans = base * base;
      return { prompt: `${base}² = ?`, answer: `${ans}`, choices: makeNumChoices(rng, ans) };
    }
    return { prompt: `√${base * base} = ?`, answer: `${base}`, choices: makeNumChoices(rng, base) };
  }

  if (variant === 'fraction') {
    const dens = lv <= 3 ? [2, 3, 4, 6] : [2, 3, 4, 5, 6, 8, 9, 10, 12];
    const d1 = pickOne(rng, dens);
    const d2 = pickOne(rng, dens);
    const n1 = randInt(rng, 1, d1 - 1);
    const n2 = randInt(rng, 1, d2 - 1);
    const rawNum = n1 * d2 + n2 * d1;
    const rawDen = d1 * d2;
    const g = gcd(rawNum, rawDen);
    const an = rawNum / g;
    const ad = rawDen / g;
    const ans = ad === 1 ? `${an}` : `${an}/${ad}`;
    const opts = new Set<string>([ans]);
    const tweaks: [number, number][] = [[1, 0], [-1, 0], [2, 0], [0, 1], [1, 1], [-1, 1]];
    let guard = 0;
    while (opts.size < 4 && guard < 60) {
      guard++;
      const [dn, dd] = pickOne(rng, tweaks);
      const cn = an + dn;
      const cd = Math.max(2, ad + dd);
      if (cn > 0) {
        const cg = gcd(cn, cd);
        opts.add(cd / cg === 1 ? `${cn / cg}` : `${cn / cg}/${cd / cg}`);
      }
    }
    return {
      prompt: `${n1}/${d1} + ${n2}/${d2} = ?`,
      subPrompt: '約分した答えを選ぶ',
      answer: ans,
      choices: shuffle(rng, Array.from(opts)),
    };
  }

  if (variant === 'ratio') {
    const a = randInt(rng, 2, 5 + lv);
    const b = randInt(rng, 2, 6 + lv);
    const k = randInt(rng, 2, 4 + Math.floor(lv / 2));
    const c = a * k;
    const ans = b * k;
    return {
      prompt: `${a} : ${b} = ${c} : ?`,
      answer: `${ans}`,
      choices: makeNumChoices(rng, ans),
    };
  }

  if (variant === 'linear-eq') {
    const a = randInt(rng, 2, 4 + lv);
    const x = randInt(rng, 2, 6 + lv * 2);
    const b = randInt(rng, 1, 10 + lv * 3);
    const plus = rng() < 0.55;
    const c = plus ? a * x + b : a * x - b;
    return {
      prompt: `${a}x ${plus ? '+' : '−'} ${b} = ${c}`,
      subPrompt: 'x の値を求める',
      answer: `x = ${x}`,
      choices: makeNumChoices(rng, x).map((v) => `x = ${v}`),
    };
  }

  if (variant === 'digit-sum') {
    const digitsCount = Math.min(10, 4 + Math.floor(lv / 2));
    const digits = Array.from({ length: digitsCount }, (_, i) => randInt(rng, i === 0 ? 1 : 0, 9));
    const ans = digits.reduce((s, d) => s + d, 0);
    return {
      prompt: digits.join(''),
      subPrompt: 'すべての桁の数字を足した合計は？',
      answer: `${ans}`,
      choices: makeNumChoices(rng, ans),
    };
  }

  if (variant === 'divisibility') {
    const divs = lv <= 2 ? [3, 4, 5] : lv <= 5 ? [3, 4, 6, 9] : [3, 4, 6, 7, 8, 9, 11];
    const d = pickOne(rng, divs);
    const base = randInt(rng, 12 + lv * 8, 45 + lv * 25);
    const ans = base * d;
    const opts = new Set<number>([ans]);
    while (opts.size < 4) {
      const cand = ans + pickOne(rng, [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 7, -7]);
      if (cand > 10 && cand % d !== 0) opts.add(cand);
    }
    return {
      prompt: `${d} の倍数を1つ選べ`,
      subPrompt: `${d} で割り切れる数`,
      answer: `${ans}`,
      choices: shuffle(rng, Array.from(opts)).map(String),
    };
  }

  if (variant === 'average') {
    const count = Math.min(6, 3 + Math.floor((lv - 1) / 3));
    const mean = randInt(rng, 10 + lv * 3, 25 + lv * 8);
    const offsets: number[] = [];
    let sumOff = 0;
    for (let i = 0; i < count - 1; i++) {
      const o = randInt(rng, -(4 + lv), 4 + lv);
      offsets.push(o);
      sumOff += o;
    }
    offsets.push(-sumOff);
    const nums = shuffle(rng, offsets.map((o) => Math.max(1, mean + o)));
    const exactMean = Math.round(nums.reduce((a, b) => a + b, 0) / nums.length);
    // Adjust last element so average is exact integer
    const diff = exactMean * nums.length - nums.reduce((a, b) => a + b, 0);
    nums[0] += diff;
    return {
      prompt: nums.join(' , '),
      subPrompt: `${count}つの数の平均値は？`,
      answer: `${exactMean}`,
      choices: makeNumChoices(rng, exactMean),
    };
  }

  if (variant === 'speed-dist') {
    const speed = randInt(rng, 2, 6 + lv) * 10;
    const hours = randInt(rng, 2, 5 + Math.floor(lv / 2));
    const dist = speed * hours;
    if (rng() < 0.5) {
      return {
        prompt: `時速${speed}km × ${hours}時間`,
        subPrompt: '進む距離は？',
        answer: `${dist}km`,
        choices: makeNumChoices(rng, dist, 'km'),
      };
    }
    return {
      prompt: `${dist}km ÷ 時速${speed}km`,
      subPrompt: 'かかる時間は？',
      answer: `${hours}時間`,
      choices: makeNumChoices(rng, hours, '時間'),
    };
  }

  if (variant === 'signed') {
    const bound = 8 + lv * 5;
    const a = randInt(rng, -bound, bound);
    const b = randInt(rng, -bound, bound);
    const op = lv >= 3 && rng() < 0.35 ? '×' : rng() < 0.5 ? '+' : '-';
    const bStr = b < 0 ? `(${b})` : `${b}`;
    let ans = 0;
    if (op === '+') ans = a + b;
    else if (op === '-') ans = a - b;
    else {
      const sa = randInt(rng, -6 - lv, 6 + lv);
      const sb = randInt(rng, -5 - Math.floor(lv / 2), -1);
      ans = sa * sb;
      return {
        prompt: `${sa} × (${sb}) = ?`,
        answer: `${ans}`,
        choices: makeNumChoices(rng, ans, '', true),
      };
    }
    return {
      prompt: `${a} ${op === '-' ? '−' : '+'} ${bStr} = ?`,
      answer: `${ans}`,
      choices: makeNumChoices(rng, ans, '', true),
    };
  }

  if (variant === 'estimate') {
    const a = randInt(rng, 18, 45 + lv * 15);
    const b = randInt(rng, 11, 29 + lv * 8);
    const exact = a * b;
    const rounded = Math.round(exact / 100) * 100;
    const opts = new Set<number>([rounded]);
    const mults = [0.6, 0.75, 1.3, 1.5, 1.75];
    while (opts.size < 4) {
      const cand = Math.max(100, Math.round((exact * pickOne(rng, mults)) / 100) * 100);
      if (cand !== rounded) opts.add(cand);
    }
    return {
      prompt: `${a} × ${b} ≈ ?`,
      subPrompt: '最も近い概算値を選ぶ',
      answer: `約${rounded}`,
      choices: shuffle(rng, Array.from(opts)).map((v) => `約${v}`),
    };
  }

  if (variant === 'prime-factor') {
    const primes = lv <= 3 ? [2, 3, 5, 7] : [2, 3, 5, 7, 11, 13];
    const factorCount = Math.min(5, 2 + Math.floor(lv / 2));
    const picked: number[] = [];
    for (let i = 0; i < factorCount; i++) picked.push(pickOne(rng, primes));
    picked.sort((x, y) => x - y);
    const num = picked.reduce((a, b) => a * b, 1);
    const ans = picked.join('×');
    const opts = new Set<string>([ans]);
    let guard = 0;
    while (opts.size < 4 && guard < 80) {
      guard++;
      const alt = [...picked];
      alt[randInt(rng, 0, alt.length - 1)] = pickOne(rng, primes);
      alt.sort((x, y) => x - y);
      const s = alt.join('×');
      if (alt.reduce((a, b) => a * b, 1) !== num) opts.add(s);
    }
    // Safety fallback using neighbor factorizations
    let extra = num + 2;
    while (opts.size < 4) {
      opts.add(factorize(extra).join('×'));
      extra++;
    }
    return {
      prompt: `${num} を素因数分解すると？`,
      answer: ans,
      choices: shuffle(rng, Array.from(opts)),
    };
  }

  if (variant === 'roman') {
    const maxR = Math.min(3500, 35 + lv * 65);
    const ans = randInt(rng, 4 + lv * 3, maxR);
    return {
      prompt: `${toRoman(ans)} = ?`,
      subPrompt: 'ローマ数字（I=1 V=5 X=10 L=50 C=100 D=500 M=1000）',
      answer: `${ans}`,
      choices: makeNumChoices(rng, ans),
    };
  }

  if (variant === 'comb') {
    const n = Math.min(10, 4 + Math.floor(lv / 2));
    const r = randInt(rng, 2, Math.min(3, n - 1));
    const isPerm = rng() < 0.45;
    let ans = 1;
    for (let i = 0; i < r; i++) ans *= n - i;
    if (!isPerm) {
      let denom = 1;
      for (let i = 2; i <= r; i++) denom *= i;
      ans = Math.round(ans / denom);
    }
    return {
      prompt: `${n}${isPerm ? 'P' : 'C'}${r} = ?`,
      subPrompt: isPerm ? `${n}個から${r}個を並べる順列` : `${n}個から${r}個を選ぶ組合せ`,
      answer: `${ans}`,
      choices: makeNumChoices(rng, ans),
    };
  }

  if (variant === 'tri-num') {
    const n = 5 + lv * 2 + randInt(rng, 0, 4);
    const ans = (n * (n + 1)) / 2;
    return {
      prompt: `1 + 2 + … + ${n} = ?`,
      subPrompt: '1から連続する整数の合計',
      answer: `${ans}`,
      choices: makeNumChoices(rng, ans),
    };
  }

  // Default: addsub (scales infinitely with level)
  const isAdd = rng() < 0.52;
  const max = 14 + lv * 14 + Math.max(0, lv - 6) * 20;
  if (isAdd) {
    const a = randInt(rng, 3 + lv * 2, max);
    const b = randInt(rng, 3 + lv * 2, max);
    const ans = a + b;
    return { prompt: `${a} + ${b} = ?`, answer: `${ans}`, choices: makeNumChoices(rng, ans) };
  }
  const a = randInt(rng, 10 + lv * 3, max + 12);
  const b = randInt(rng, 3, a - 1);
  const ans = a - b;
  return { prompt: `${a} − ${b} = ?`, answer: `${ans}`, choices: makeNumChoices(rng, ans) };
}

export function RapidArithmetic({ seed, level, variant = 'addsub', isActive, onComplete }: GameProps) {
  const quick3 = ['addsub', 'muldiv', 'missing', 'three-term', 'compare', 'signed', 'modulo'];
  const totalRounds = quick3.includes(variant) ? (level <= 3 ? 3 : 4) : level <= 4 ? 2 : 3;

  const questions = useMemo(
    () => Array.from({ length: totalRounds }, (_, i) => buildQuestion(seed + i * 7919, level, variant)),
    [seed, level, variant, totalRounds]
  );

  const [round, setRound] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [done, setDone] = useState(false);
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isActive && round === 0 && !done) startRef.current = Date.now();
  }, [isActive, round, done]);

  const current = questions[round];

  const handlePick = (val: string) => {
    if (done || selected !== null) return;
    setSelected(val);
    const ok = val === current.answer;
    if (ok) sound.tap();
    else sound.wrong();
    const nextMistakes = ok ? mistakes : mistakes + 1;
    setMistakes(nextMistakes);

    window.setTimeout(() => {
      if (round + 1 < totalRounds) {
        setRound((r) => r + 1);
        setSelected(null);
      } else {
        setDone(true);
        const timeMs = Math.max(300, Date.now() - startRef.current);
        const allOk = nextMistakes === 0;
        if (allOk) sound.correct();
        onComplete({
          correct: allOk,
          score: allOk ? 100 : 0,
          timeMs,
          detail: allOk
            ? `${totalRounds}問連続正解（${(timeMs / 1000).toFixed(1)}秒）`
            : `${totalRounds - nextMistakes}/${totalRounds}問正解`,
        });
      }
    }, ok ? 160 : 480);
  };

  return (
    <div className="game-stage">
      <div className="round-dots">
        {questions.map((_, i) => (
          <span
            key={i}
            className={`round-dot ${i < round ? 'done' : i === round ? 'current' : ''}`}
          />
        ))}
      </div>

      {current.subPrompt && <div className="pill-banner">{current.subPrompt}</div>}
      <div className="math-prompt mono">{current.prompt}</div>

      <div className={`choice-grid cols-${current.cols ?? 2}`}>
        {current.choices.map((c) => {
          let cls = 'choice-btn mono';
          if (selected !== null) {
            if (c === current.answer) cls += ' is-correct';
            else if (c === selected) cls += ' is-wrong';
          }
          return (
            <button
              key={c}
              type="button"
              className={cls}
              onClick={() => handlePick(c)}
              disabled={done || selected !== null}
            >
              {c}
            </button>
          );
        })}
      </div>
    </div>
  );
}
