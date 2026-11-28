// 橋をかけろ（Hashiwokakero）の盤面モデル。
// 島は格子点の上。橋は縦か横の直線で、間の島を飛び越えず、同じ 2 島のあいだは最大 2 本。

export type IslandDef = [x: number, y: number, n: number];
/** 解の橋: [島 a の番号, 島 b の番号, 本数]（a < b） */
export type BridgeDef = [a: number, b: number, count: number];

export interface LevelDef {
  id: string;
  seed: number;
  w: number;
  h: number;
  isl: IslandDef[];
  sol: BridgeDef[];
  /** 解くのに要る推論の最大段階（1 数え / 2 つながり / 3 一手先） */
  tier: 1 | 2 | 3;
  /** 段階 2・3 の推論を使った回数 */
  t2: number;
  t3: number;
}

export interface Edge {
  a: number;
  b: number;
  horiz: boolean;
  /** 島 a・島 b の格子座標（a が左／上） */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Puzzle {
  w: number;
  h: number;
  /** 島ごとの座標と数字 */
  x: number[];
  y: number[];
  n: number[];
  /** となり合う島どうしの、橋をかけられる線（本数 0〜2） */
  edges: Edge[];
  /** 島ごとの、つながる線の番号 */
  inc: number[][];
  /** 線ごとの、交差する線の番号 */
  cross: number[][];
  /** 橋の本数の合計（数字の合計 / 2） */
  total: number;
}

export function buildPuzzle(l: { w: number; h: number; isl: IslandDef[] }): Puzzle {
  const { w, h } = l;
  const at = new Int16Array(w * h).fill(-1);
  l.isl.forEach(([x, y], i) => (at[y * w + x] = i));
  const edges: Edge[] = [];
  const inc: number[][] = l.isl.map(() => []);
  const add = (a: number, b: number, horiz: boolean): void => {
    const [x1, y1] = l.isl[a]!;
    const [x2, y2] = l.isl[b]!;
    inc[a]!.push(edges.length);
    inc[b]!.push(edges.length);
    edges.push({ a, b, horiz, x1, y1, x2, y2 });
  };
  l.isl.forEach(([x, y], i) => {
    for (let xx = x + 1; xx < w; xx++) {
      const j = at[y * w + xx]!;
      if (j >= 0) {
        add(i, j, true);
        break;
      }
    }
    for (let yy = y + 1; yy < h; yy++) {
      const j = at[yy * w + x]!;
      if (j >= 0) {
        add(i, j, false);
        break;
      }
    }
  });
  const cross: number[][] = edges.map(() => []);
  edges.forEach((e, i) => {
    if (!e.horiz) return;
    edges.forEach((f, j) => {
      if (f.horiz) return;
      if (f.x1 > e.x1 && f.x1 < e.x2 && e.y1 > f.y1 && e.y1 < f.y2) {
        cross[i]!.push(j);
        cross[j]!.push(i);
      }
    });
  });
  return {
    w,
    h,
    x: l.isl.map((s) => s[0]),
    y: l.isl.map((s) => s[1]),
    n: l.isl.map((s) => s[2]),
    edges,
    inc,
    cross,
    total: l.isl.reduce((s, i) => s + i[2], 0) / 2,
  };
}

/** 解の本数を、線ごとの配列にする。 */
export function solutionOf(p: Puzzle, l: LevelDef): Uint8Array {
  const out = new Uint8Array(p.edges.length);
  for (const [a, b, c] of l.sol) {
    const k = p.edges.findIndex((e) => e.a === a && e.b === b);
    if (k >= 0) out[k] = c;
  }
  return out;
}

export function degrees(p: Puzzle, cnt: Uint8Array): number[] {
  const d = p.n.map(() => 0);
  p.edges.forEach((e, k) => {
    d[e.a]! += cnt[k]!;
    d[e.b]! += cnt[k]!;
  });
  return d;
}

export const bridgeTotal = (cnt: Uint8Array): number => cnt.reduce((s, v) => s + v, 0);

/** 線 k を 1 本ふやせるか。 */
export function canAdd(p: Puzzle, cnt: Uint8Array, k: number, deg = degrees(p, cnt)): boolean {
  const e = p.edges[k]!;
  if (cnt[k]! >= 2) return false;
  if (deg[e.a]! >= p.n[e.a]! || deg[e.b]! >= p.n[e.b]!) return false;
  return !p.cross[k]!.some((c) => cnt[c]! > 0);
}

/** タップ・ドラッグで線 k を回したときの結果。0 → 1 → 2 → 0。ふやせないときは消す（0 のときだけ拒む）。 */
export function cycle(p: Puzzle, cnt: Uint8Array, k: number): { value: number; ok: boolean; why?: 'cross' | 'full' } {
  const v = cnt[k]!;
  if (v >= 2) return { value: 0, ok: true };
  if (canAdd(p, cnt, k)) return { value: v + 1, ok: true };
  if (v > 0) return { value: 0, ok: true };
  const crossing = p.cross[k]!.some((c) => cnt[c]! > 0);
  return { value: 0, ok: false, why: crossing ? 'cross' : 'full' };
}

export interface Analysis {
  deg: number[];
  /** 数字どおりに橋が出ている島 */
  done: boolean[];
  /** 赤くする島（数字超過・もうどうやっても満たせない・閉じたかたまり） */
  bad: boolean[];
  win: boolean;
}

function components(p: Puzzle, cnt: Uint8Array): number[] {
  const par = p.n.map((_, i) => i);
  const find = (i: number): number => {
    while (par[i] !== i) {
      par[i] = par[par[i]!]!;
      i = par[i]!;
    }
    return i;
  };
  p.edges.forEach((e, k) => {
    if (cnt[k]! > 0) par[find(e.a)] = find(e.b);
  });
  return p.n.map((_, i) => find(i));
}

export function analyze(p: Puzzle, cnt: Uint8Array): Analysis {
  const deg = degrees(p, cnt);
  const N = p.n.length;
  const done = p.n.map((n, i) => deg[i] === n);
  const bad = p.n.map((n, i) => deg[i]! > n);
  // もうどうやっても満たせない島: あと何本ふやせるかの上限が足りない
  for (let i = 0; i < N; i++) {
    const need = p.n[i]! - deg[i]!;
    if (need <= 0) continue;
    let room = 0;
    for (const k of p.inc[i]!) {
      if (p.cross[k]!.some((c) => cnt[c]! > 0)) continue;
      const e = p.edges[k]!;
      const o = e.a === i ? e.b : e.a;
      room += Math.min(2 - cnt[k]!, p.n[o]! - deg[o]!);
    }
    if (room < need) bad[i] = true;
  }
  // 数字がそろったのに、全体につながっていないかたまり
  const comp = components(p, cnt);
  const size = new Map<number, number>();
  const open = new Map<number, number>();
  comp.forEach((c, i) => {
    size.set(c, (size.get(c) ?? 0) + 1);
    open.set(c, (open.get(c) ?? 0) + p.n[i]! - deg[i]!);
  });
  const connected = size.size === 1;
  comp.forEach((c, i) => {
    if (!connected && (open.get(c) ?? 0) === 0 && deg[i]! > 0) bad[i] = true;
  });
  const win = connected && done.every(Boolean) && !bad.some(Boolean);
  return { deg, done, bad, win };
}

/** 画面の線の 2 点（島の中心どうし）の間にある、同じ向きの線を探す。 */
export function edgeBetween(p: Puzzle, i: number, j: number): number {
  return p.edges.findIndex((e) => (e.a === i && e.b === j) || (e.a === j && e.b === i));
}
