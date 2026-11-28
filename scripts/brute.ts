// 解の個数を数える、もう 1 つの方式。src/ の engine.ts・solver.ts を使わず、島の座標だけから
// 線・交差を作り直し、手筋を使わない全探索（島の数字による枝刈りだけ）で数える。
// 二重確認のため、solver.ts の countSolutions とは別の実装にしてある。

export function bruteCount(
  isl: [number, number, number][],
  limit = 2,
): { count: number; first: number[][] | null } {
  const N = isl.length;
  // 線: 各島から右・下に最初に当たる島
  const E: { a: number; b: number; h: boolean }[] = [];
  for (let i = 0; i < N; i++) {
    const [x, y] = isl[i]!;
    let right = -1;
    let down = -1;
    for (let j = 0; j < N; j++) {
      const [u, v] = isl[j]!;
      if (v === y && u > x && (right < 0 || u < isl[right]![0])) right = j;
      if (u === x && v > y && (down < 0 || v < isl[down]![1])) down = j;
    }
    if (right >= 0) E.push({ a: i, b: right, h: true });
    if (down >= 0) E.push({ a: i, b: down, h: false });
  }
  const M = E.length;
  const cross: number[][] = E.map(() => []);
  for (let i = 0; i < M; i++)
    for (let j = 0; j < M; j++) {
      const e = E[i]!;
      const f = E[j]!;
      if (!e.h || f.h) continue;
      const ex1 = isl[e.a]![0], ex2 = isl[e.b]![0], ey = isl[e.a]![1];
      const fx = isl[f.a]![0], fy1 = isl[f.a]![1], fy2 = isl[f.b]![1];
      if (fx > ex1 && fx < ex2 && ey > fy1 && ey < fy2) {
        cross[i]!.push(j);
        cross[j]!.push(i);
      }
    }
  // 島の番号順に並べ替え: 先に終わる島ができ、枝刈りが効く
  const order = E.map((_, i) => i).sort((p, q) => Math.max(E[p]!.a, E[p]!.b) - Math.max(E[q]!.a, E[q]!.b) || p - q);
  const rem = isl.map((s) => s[2]);
  const ucap = isl.map(() => 0);
  for (const e of E) {
    ucap[e.a]! += 2;
    ucap[e.b]! += 2;
  }
  const val = new Array<number>(M).fill(0);
  let count = 0;
  let first: number[][] | null = null;

  const connected = (): boolean => {
    const par = Array.from({ length: N }, (_, i) => i);
    const f = (i: number): number => (par[i] === i ? i : (par[i] = f(par[i]!)));
    E.forEach((e, k) => {
      if (val[k]! > 0) par[f(e.a)] = f(e.b);
    });
    const r = f(0);
    return par.every((_, i) => f(i) === r);
  };

  const rec = (idx: number): void => {
    if (count >= limit) return;
    if (idx === M) {
      if (rem.some((r) => r !== 0)) return;
      if (!connected()) return;
      count++;
      first ??= E.map((e, k) => [e.a, e.b, val[k]!]).filter((t) => t[2]! > 0).map((t) => t.slice());
      return;
    }
    const k = order[idx]!;
    const e = E[k]!;
    ucap[e.a]! -= 2;
    ucap[e.b]! -= 2;
    for (let v = 0; v <= 2; v++) {
      if (v > 0 && cross[k]!.some((c) => val[c]! > 0)) break;
      if (rem[e.a]! - v < 0 || rem[e.b]! - v < 0) break;
      rem[e.a]! -= v;
      rem[e.b]! -= v;
      val[k] = v;
      if (rem[e.a]! <= ucap[e.a]! && rem[e.b]! <= ucap[e.b]!) rec(idx + 1);
      rem[e.a]! += v;
      rem[e.b]! += v;
      val[k] = 0;
    }
    ucap[e.a]! += 2;
    ucap[e.b]! += 2;
  };
  rec(0);
  return { count, first };
}
