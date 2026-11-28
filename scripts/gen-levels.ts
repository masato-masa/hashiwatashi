// 面を作って src/levels.json に書く。  npm run levels
// ワールドごとに多数のシードを試し、唯一解・論理だけで解ける配置から 8 面を選ぶ（島の数が少しずつ増え、必要な段階が上がる）。
import { writeFileSync } from 'node:fs';
import { make } from './gen-core.ts';
import type { Made } from './gen-core.ts';
import { WORLDS } from './worlds.ts';

const out: unknown[] = [];
const t0 = Date.now();
WORLDS.forEach((ws, wi) => {
  const pool: (Made & { seed: number })[] = [];
  const base = (wi + 1) * 1_000_000;
  const want = 4000;
  for (let s = 1; s <= 60000 && pool.length < want; s++) {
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
      const key =
        Math.abs(c.isl.length - target) * 10 +
        (minT === 3 ? Math.abs(c.t3 - wantT3) * 3 + c.t2 * 0.2 : minT === 2 ? Math.abs(c.t2 - want2) * 2 : 0) +
        (c.seed % 997) / 1e4;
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
    console.log(`${wi + 1}-${j + 1} seed ${best.seed} 島 ${best.isl.length} 段階 ${best.tier} t2 ${best.t2} t3 ${best.t3}`);
  }
  out.push({ name: ws.name, trick: ws.trick, levels });
});
writeFileSync('src/levels.json', JSON.stringify(out));
console.log(`書き出しました（${Date.now() - t0}ms）`);
