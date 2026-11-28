// 面の作り方。解（橋の配置）を先に作り、そこから島の数字を出す。
// 唯一解になり、論理だけで解けた配置だけを返す。シードから決まる（同じシード → 同じ面）。

import { buildPuzzle } from '../src/engine.ts';
import type { BridgeDef, IslandDef } from '../src/engine.ts';
import { countSolutions, logicSolve } from '../src/solver.ts';

export interface Spec {
  w: number;
  h: number;
  nMin: number;
  nMax: number;
  maxTier: 1 | 2 | 3;
}

export interface Made {
  isl: IslandDef[];
  sol: BridgeDef[];
  tier: 1 | 2 | 3;
  t2: number;
  t3: number;
}

export function rngOf(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** 橋の配置（島の座標と橋）だけを作る。唯一解かどうかはまだ見ない。 */
export function layout(seed: number, spec: Spec): { pts: [number, number][]; br: BridgeDef[] } | null {
  const rnd = rngOf(seed);
  const { w, h } = spec;
  const target = spec.nMin + Math.floor(rnd() * (spec.nMax - spec.nMin + 1));
  const occ = new Int8Array(w * h); // 0 空 / 1 島 / 2 橋（横） / 3 橋（縦）
  const pts: [number, number][] = [];
  const br: [number, number, number][] = [];
  const put = (x: number, y: number): number => {
    occ[y * w + x] = 1;
    pts.push([x, y]);
    return pts.length - 1;
  };
  const x0 = Math.floor(rnd() * w);
  const y0 = Math.floor(rnd() * h);
  put(x0, y0);
  const maxLen = Math.max(2, Math.round(Math.max(w, h) * 0.55));
  for (let tries = 0; pts.length < target && tries < 600; tries++) {
    const s = Math.floor(rnd() * pts.length);
    const [sx, sy] = pts[s]!;
    const [dx, dy] = DIRS[Math.floor(rnd() * 4)]!;
    let free = 0;
    while (free < maxLen) {
      const x = sx + dx * (free + 1);
      const y = sy + dy * (free + 1);
      if (x < 0 || y < 0 || x >= w || y >= h || occ[y * w + x] !== 0) break;
      free++;
    }
    if (free === 0) continue;
    // 短めを好む（長い橋ばかりだと交差の余地がなくなる）
    const L = 1 + Math.floor(Math.pow(rnd(), 1.6) * free);
    const nx = sx + dx * L;
    const ny = sy + dy * L;
    const horiz = dy === 0;
    for (let t = 1; t < L; t++) occ[(sy + dy * t) * w + (sx + dx * t)] = horiz ? 2 : 3;
    const j = put(nx, ny);
    br.push([s, j, rnd() < 0.62 ? 1 : 2]);
  }
  if (pts.length < spec.nMin) return null;
  // 輪をつくる橋: 見える島どうしで、間が空いているもの
  const pExtra = 0.25 + rnd() * 0.5;
  const cand: [number, number][] = [];
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      const [ax, ay] = pts[i]!;
      const [bx, by] = pts[j]!;
      if (ax !== bx && ay !== by) continue;
      if (br.some((b) => (b[0] === i && b[1] === j) || (b[0] === j && b[1] === i))) continue;
      cand.push([i, j]);
    }
  for (let i = cand.length - 1; i > 0; i--) {
    const k = Math.floor(rnd() * (i + 1));
    [cand[i], cand[k]] = [cand[k]!, cand[i]!];
  }
  for (const [i, j] of cand) {
    const [ax, ay] = pts[i]!;
    const [bx, by] = pts[j]!;
    const dx = Math.sign(bx - ax);
    const dy = Math.sign(by - ay);
    const len = Math.abs(bx - ax) + Math.abs(by - ay);
    let clear = true;
    for (let t = 1; t < len; t++) if (occ[(ay + dy * t) * w + (ax + dx * t)] !== 0) clear = false;
    if (!clear || rnd() > pExtra) continue;
    for (let t = 1; t < len; t++) occ[(ay + dy * t) * w + (ax + dx * t)] = dy === 0 ? 2 : 3;
    br.push([i, j, rnd() < 0.5 ? 1 : 2]);
  }
  return { pts, br };
}

export function make(seed: number, spec: Spec): Made | null {
  const lay = layout(seed, spec);
  if (!lay) return null;
  const { pts, br } = lay;
  // 島を (y, x) 順に並べ替えて番号を振り直す
  const order = pts.map((_, i) => i).sort((a, b) => pts[a]![1] - pts[b]![1] || pts[a]![0] - pts[b]![0]);
  const idx = new Map(order.map((o, i) => [o, i]));
  const n = pts.map(() => 0);
  for (const [a, b, c] of br) {
    n[a]! += c;
    n[b]! += c;
  }
  const isl: IslandDef[] = order.map((o) => [pts[o]![0], pts[o]![1], n[o]!]);
  const sol: BridgeDef[] = br
    .map(([a, b, c]): BridgeDef => {
      const A = idx.get(a)!;
      const B = idx.get(b)!;
      return [Math.min(A, B), Math.max(A, B), c];
    })
    .sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const p = buildPuzzle({ w: spec.w, h: spec.h, isl });
  // 数字が大きすぎる島（8 以下だが 1 島 5 以上は見づらい）は許す。唯一解を見る。
  const cs = countSolutions(p, 2);
  if (cs.count !== 1) return null;
  const lg = logicSolve(p);
  if (!lg.solved || lg.tier > spec.maxTier) return null;
  return { isl, sol, tier: lg.tier, t2: lg.t2, t3: lg.t3 };
}
