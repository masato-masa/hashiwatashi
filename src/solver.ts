// 論理ソルバー。人が使う手筋だけで橋を決めていく。
//
// 線ごとに「本数の下限 lo・上限 hi」を持ち、手筋で幅をせばめる。
//   段階 1 数え     島の数字と、ほかの行き先の合計から決まる（4 の島の 2+2…、交差でふさがる）
//   段階 2 つながり 数字がそろって輪がとじる橋は かけない／かたまりの出口がここだけなら かける
//   段階 3 一手先   「ここを N 本にしたら」と 1 つだけ仮定して、段階 1・2 で矛盾したら取り消す
// 推測（行きづまったら当てずっぽうで進める）は使わない。

import type { Puzzle } from './engine.ts';

export interface State {
  lo: Uint8Array;
  hi: Uint8Array;
}

export const initState = (p: Puzzle): State => ({
  lo: new Uint8Array(p.edges.length),
  hi: new Uint8Array(p.edges.length).fill(2),
});
const copy = (s: State): State => ({ lo: s.lo.slice(), hi: s.hi.slice() });

export interface Deduction {
  edge: number;
  kind: 'lo' | 'hi';
  value: number;
  tier: 1 | 2 | 3;
  /** 理由の元になった島（1 の手筋）／仮定した本数（3） */
  island: number;
  /** 手筋の種類 */
  rule: 'count' | 'cross' | 'close' | 'exit' | 'look';
  /** 数えの根拠: 島の数字・ほかの線の上限の合計 */
  n?: number;
  others?: number;
  assumed?: number;
}

type Log = Deduction[] | null;

/** -1 矛盾 / 0 変化なし / 1 変化あり */
function rule1(p: Puzzle, s: State, log: Log): number {
  let changed = 0;
  const N = p.n.length;
  for (let i = 0; i < N; i++) {
    const inc = p.inc[i]!;
    let sumLo = 0;
    let sumHi = 0;
    for (const k of inc) {
      sumLo += s.lo[k]!;
      sumHi += s.hi[k]!;
    }
    const n = p.n[i]!;
    if (sumLo > n || sumHi < n) return -1;
    for (const k of inc) {
      const oLo = sumLo - s.lo[k]!;
      const oHi = sumHi - s.hi[k]!;
      const nh = Math.min(s.hi[k]!, n - oLo);
      const nl = Math.max(s.lo[k]!, n - oHi);
      if (nl > nh) return -1;
      if (nl > s.lo[k]!) {
        s.lo[k] = nl;
        changed = 1;
        log?.push({ edge: k, kind: 'lo', value: nl, tier: 1, island: i, rule: 'count', n, others: oHi });
        return 1; // 1 つ変えたら、合計を取り直す
      }
      if (nh < s.hi[k]!) {
        s.hi[k] = nh;
        changed = 1;
        log?.push({ edge: k, kind: 'hi', value: nh, tier: 1, island: i, rule: 'count', n, others: oHi });
        return 1;
      }
    }
  }
  for (let k = 0; k < p.edges.length; k++) {
    if (s.lo[k]! === 0) continue;
    for (const c of p.cross[k]!) {
      if (s.lo[c]! > 0) return -1;
      if (s.hi[c]! > 0) {
        s.hi[c] = 0;
        changed = 1;
        log?.push({ edge: c, kind: 'hi', value: 0, tier: 1, island: p.edges[k]!.a, rule: 'cross' });
      }
    }
  }
  return changed;
}

interface Comps {
  id: number[];
  size: Map<number, number>;
  open: Map<number, number>;
}
function comps(p: Puzzle, s: State): Comps {
  const N = p.n.length;
  const par = Array.from({ length: N }, (_, i) => i);
  const find = (i: number): number => {
    while (par[i] !== i) {
      par[i] = par[par[i]!]!;
      i = par[i]!;
    }
    return i;
  };
  const deg = new Array<number>(N).fill(0);
  p.edges.forEach((e, k) => {
    const v = s.lo[k]!;
    if (v > 0) {
      par[find(e.a)] = find(e.b);
      deg[e.a]! += v;
      deg[e.b]! += v;
    }
  });
  const id = par.map((_, i) => find(i));
  const size = new Map<number, number>();
  const open = new Map<number, number>();
  id.forEach((c, i) => {
    size.set(c, (size.get(c) ?? 0) + 1);
    open.set(c, (open.get(c) ?? 0) + p.n[i]! - deg[i]!);
  });
  return { id, size, open };
}

function rule2(p: Puzzle, s: State, log: Log): number {
  const N = p.n.length;
  const c = comps(p, s);
  // 数字がそろったのに、全体ではないかたまり → 矛盾
  for (const [id, sz] of c.size) if (sz < N && c.open.get(id) === 0) return -1;
  // 橋の通れる線（hi>0）だけでも、全体がつながらない → 矛盾
  const seen = new Set<number>([0]);
  const stack = [0];
  while (stack.length) {
    const i = stack.pop()!;
    for (const k of p.inc[i]!) {
      if (s.hi[k]! === 0) continue;
      const e = p.edges[k]!;
      const o = e.a === i ? e.b : e.a;
      if (!seen.has(o)) {
        seen.add(o);
        stack.push(o);
      }
    }
  }
  if (seen.size < N) return -1;
  // 輪がとじる橋は かけない
  for (let k = 0; k < p.edges.length; k++) {
    if (s.lo[k]! >= s.hi[k]!) continue;
    const e = p.edges[k]!;
    const ca = c.id[e.a]!;
    const cb = c.id[e.b]!;
    for (let v = s.lo[k]! + 1; v <= s.hi[k]!; v++) {
      const d = v - s.lo[k]!;
      const open = ca === cb ? c.open.get(ca)! - 2 * d : c.open.get(ca)! + c.open.get(cb)! - 2 * d;
      const size = ca === cb ? c.size.get(ca)! : c.size.get(ca)! + c.size.get(cb)!;
      if (open === 0 && size < N) {
        s.hi[k] = v - 1;
        log?.push({ edge: k, kind: 'hi', value: v - 1, tier: 2, island: e.a, rule: 'close' });
        return 1;
      }
    }
  }
  // かたまりの出口が 1 本しか残っていなければ、そこは かける
  for (const [id, sz] of c.size) {
    if (sz >= N) continue;
    let exit = -1;
    let cntExit = 0;
    for (let k = 0; k < p.edges.length; k++) {
      if (s.hi[k]! === 0) continue;
      const e = p.edges[k]!;
      const ina = c.id[e.a] === id;
      const inb = c.id[e.b] === id;
      if (ina !== inb) {
        exit = k;
        cntExit++;
      }
    }
    if (cntExit === 0) return -1;
    if (cntExit === 1 && s.lo[exit]! === 0) {
      s.lo[exit] = 1;
      log?.push({ edge: exit, kind: 'lo', value: 1, tier: 2, island: p.edges[exit]!.a, rule: 'exit' });
      return 1;
    }
  }
  return 0;
}

/** 段階 1・2 だけで行き着くところまで。矛盾なら false。 */
function closure(p: Puzzle, s: State): boolean {
  for (;;) {
    let r = rule1(p, s, null);
    if (r < 0) return false;
    if (r > 0) continue;
    r = rule2(p, s, null);
    if (r < 0) return false;
    if (r === 0) break;
  }
  return fixedOk(p, s);
}

const isFixed = (s: State): boolean => s.lo.every((v, k) => v === s.hi[k]);

/** すべて決まったとき、数字どおり・交差なし・つながっている。 */
function fixedOk(p: Puzzle, s: State): boolean {
  if (!isFixed(s)) return true;
  const N = p.n.length;
  const deg = new Array<number>(N).fill(0);
  const c = comps(p, s);
  p.edges.forEach((e, k) => {
    deg[e.a]! += s.lo[k]!;
    deg[e.b]! += s.lo[k]!;
  });
  return deg.every((d, i) => d === p.n[i]) && c.size.size === 1;
}

/** 段階 3: 線 1 本について「この本数だと仮定」して矛盾するものを 1 つ取り消す。 */
function lookahead(p: Puzzle, s: State, log: Log): boolean {
  for (let k = 0; k < p.edges.length; k++) {
    const lo = s.lo[k]!;
    const hi = s.hi[k]!;
    if (lo === hi) continue;
    for (const v of [lo, hi]) {
      const t = copy(s);
      t.lo[k] = v;
      t.hi[k] = v;
      if (closure(p, t)) continue;
      if (v === lo) s.lo[k] = lo + 1;
      else s.hi[k] = hi - 1;
      log?.push({
        edge: k,
        kind: v === lo ? 'lo' : 'hi',
        value: v === lo ? lo + 1 : hi - 1,
        tier: 3,
        island: p.edges[k]!.a,
        rule: 'look',
        assumed: v,
      });
      return true;
    }
  }
  return false;
}

export interface LogicResult {
  solved: boolean;
  tier: 1 | 2 | 3;
  t2: number;
  t3: number;
  state: State;
  log: Deduction[];
}

/** 人の手筋だけで解く。from を渡すと、その状態（確定した橋 lo・使えない線 hi）から始める。 */
export function logicSolve(p: Puzzle, from?: State, keepLog = false): LogicResult {
  const s = from ? copy(from) : initState(p);
  const log: Deduction[] = [];
  const L = keepLog ? log : null;
  let tier: 1 | 2 | 3 = 1;
  let t2 = 0;
  let t3 = 0;
  const fail = (): LogicResult => ({ solved: false, tier, t2, t3, state: s, log });
  for (let guard = 0; guard < 4000; guard++) {
    const r1 = rule1(p, s, L);
    if (r1 < 0) return fail();
    if (r1 > 0) continue;
    if (isFixed(s)) break;
    const r2 = rule2(p, s, L);
    if (r2 < 0) return fail();
    if (r2 > 0) {
      t2++;
      tier = Math.max(tier, 2) as 1 | 2 | 3;
      continue;
    }
    if (lookahead(p, s, L)) {
      t3++;
      tier = 3;
      continue;
    }
    return fail();
  }
  return { solved: fixedOk(p, s) && isFixed(s), tier, t2, t3, state: s, log };
}

/** 解の個数を数える（limit に達したら打ち切り）。段階 1・2 の手筋で枝を刈りながら、決まらない線で場合分け。 */
export function countSolutions(p: Puzzle, limit = 2): { count: number; first: number[] | null } {
  let count = 0;
  let first: number[] | null = null;
  const go = (s: State): void => {
    if (count >= limit) return;
    if (!closure(p, s)) return;
    const k = s.lo.findIndex((v, i) => v !== s.hi[i]);
    if (k < 0) {
      count++;
      first ??= Array.from(s.lo);
      return;
    }
    for (let v = s.lo[k]!; v <= s.hi[k]!; v++) {
      const t = copy(s);
      t.lo[k] = v;
      t.hi[k] = v;
      go(t);
    }
  };
  go(initState(p));
  return { count, first };
}

// ---- ヒント ----

export interface Hint {
  kind: 'wrong' | 'ded';
  edge: number;
  /** ded: かけるべき本数 */
  value: number;
  /** 理由に関わる島 */
  focus: number[];
  reason: string;
}

/** いま引いてある橋 cnt から、論理で必ず決まる橋を 1 本。まちがいがあれば、まずそれを指す。 */
export function hintFor(p: Puzzle, cnt: Uint8Array, sol: Uint8Array): Hint | null {
  for (let k = 0; k < cnt.length; k++) {
    if (cnt[k]! > sol[k]!) {
      const e = p.edges[k]!;
      return {
        kind: 'wrong',
        edge: k,
        value: sol[k]!,
        focus: [e.a, e.b],
        reason: sol[k] === 0 ? 'この橋は まちがい。ここには かからないよ' : 'この橋は 1 本だけ。2 本は多いよ',
      };
    }
  }
  const s = initState(p);
  s.lo.set(cnt);
  const r = logicSolve(p, s, true);
  for (const d of r.log) {
    if (d.kind !== 'lo' || d.value <= cnt[d.edge]!) continue;
    const e = p.edges[d.edge]!;
    const focus = [e.a, e.b];
    let reason: string;
    if (d.rule === 'count') {
      const i = d.island;
      focus.push(i);
      const n = d.n!;
      const o = d.others!;
      reason =
        o === 0
          ? `「${n}」の島は、行ける先が ここだけ。${n} 本ぜんぶ ここへ`
          : `「${n}」の島は、ほかへは 多くても ${o} 本。のこりの ${d.value} 本は ここ`;
    } else if (d.rule === 'exit') {
      reason = 'このかたまりから 外へ出る道は ここだけ。つながるには かけるしかない';
    } else {
      reason = `ここが ${d.assumed} 本だと あとで 数が 合わなくなる（一手先まで 読むと わかる）`;
    }
    return { kind: 'ded', edge: d.edge, value: d.value, focus, reason };
  }
  return null;
}
