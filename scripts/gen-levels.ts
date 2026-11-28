// 面を作って src/levels.json に書く。  npm run levels
// ワールドごとに多数のシードを試し、唯一解・論理だけで解ける配置から 8 面を選ぶ（島の数が少しずつ増え、必要な段階が上がる）。
import { writeFileSync } from 'node:fs';
import { make } from './gen-core.ts';
import type { Made } from './gen-core.ts';
import { WORLDS } from './worlds.ts';

/** 島の偏り（0 に近いほど盤にまんべんなく散る）。重心のずれ + 4 分割の偏り + 盤の使い残し */
function spread(isl: [number, number, number][], w: number, h: number): number {
  const n = isl.length;
  const cx = isl.reduce((a, [x]) => a + x, 0) / n;
  const cy = isl.reduce((a, [, y]) => a + y, 0) / n;
  const off = (Math.abs(cx - (w - 1) / 2) + Math.abs(cy - (h - 1) / 2)) / (w - 1);
  const q = [0, 0, 0, 0];
  for (const [x, y] of isl) q[(x >= w / 2 ? 1 : 0) + (y >= h / 2 ? 2 : 0)]!++;
  const imb = (Math.max(...q) - Math.min(...q)) / n;
  const xs = isl.map((i) => i[0]);
  const ys = isl.map((i) => i[1]);
  const unused = (w - 1 - (Math.max(...xs) - Math.min(...xs)) + (h - 1 - (Math.max(...ys) - Math.min(...ys)))) / (w - 1);
  return off + imb * 0.5 + unused * 0.6;
}

const out: unknown[] = [];
const t0 = Date.now();
WORLDS.forEach((ws, wi) => {
  const pool: (Made & { seed: number })[] = [];
  const base = (wi + 1) * 1_000_000;
  const want = 30000;
  for (let s = 1; s <= 400000 && pool.length < want; s++) {
    const m = make(base + s, ws);
    if (m) pool.push({ ...m, seed: base + s });
  }
  const used = new Set<string>();
  const levels: unknown[] = [];
  let t3seen = 0;
  let t2seen = 0;
  for (let j = 0; j < 8; j++) {
    const target = Math.round(ws.nMin + ((ws.nMax - ws.nMin) * j) / 7);
    const minT = ws.minTier[j]!;
    const wantT3 = minT === 3 ? 1 + t3seen : 0;
    let best: (typeof pool)[number] | null = null;
    let bestKey = Infinity;
    for (const c of pool) {
      if (c.tier !== minT) continue;
      const want2 = 1 + t2seen;
      // HW-4: 島の分布（重心の偏り・4 分割の偏り・盤の使い切り）と、手筋の回数を選別に足す
      const sp = spread(c.isl, ws.w, ws.h);
      const wantT2 = Math.min(2 + t2seen, 6);
      const tech =
        minT === 3
          ? Math.abs(c.t3 - wantT3) * 6 + Math.max(0, 2 - c.t2) * 4
          : minT === 2
            ? Math.abs(c.t2 - wantT2) * 3
            : 0;
      const key = Math.abs(c.isl.length - target) * 10 + sp * 40 + tech + (c.seed % 997) / 1e4;
      const rows = JSON.stringify(c.isl);
      if (used.has(rows)) continue;
      if (key < bestKey) {
        bestKey = key;
        best = c;
      }
    }
    if (!best) throw new Error(`W${wi + 1}-${j + 1} が作れない`);
    used.add(JSON.stringify(best.isl));
    if (minT === 3) t3seen++;
    if (minT === 2) t2seen++;
    levels.push({ id: `${wi + 1}-${j + 1}`, seed: best.seed, w: ws.w, h: ws.h, isl: best.isl, sol: best.sol, tier: best.tier, t2: best.t2, t3: best.t3 });
    console.log(`${wi + 1}-${j + 1} seed ${best.seed} 島 ${best.isl.length} 段階 ${best.tier} t2 ${best.t2} t3 ${best.t3} 偏り ${spread(best.isl, ws.w, ws.h).toFixed(2)}`);
  }
  out.push({ name: ws.name, trick: ws.trick, levels });
});
writeFileSync('src/levels.json', JSON.stringify(out));
console.log(`書き出しました（${Date.now() - t0}ms）`);
