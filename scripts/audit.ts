// 全面の再検証。  npm test
//  1 シードから作り直すと同じ面になる（決定性）
//  2 唯一解（solver の探索）と、brute.ts の全探索（別実装）の両方で解が 1 通り、保存した解と一致
//  3 論理だけで解ける（推測なし）。記録した段階と一致
//  4 解がルールを満たす（数字・交差なし・全部つながる）
//  5 ヒントだけで最後まで進める。まちがった橋は最初に指摘される
import { analyze, buildPuzzle, solutionOf } from '../src/engine.ts';
import type { LevelDef } from '../src/engine.ts';
import data from '../src/levels.json' with { type: 'json' };
import { countSolutions, hintFor, logicSolve } from '../src/solver.ts';
import { bruteCount } from './brute.ts';
import { make } from './gen-core.ts';
import { WORLDS } from './worlds.ts';

const ALL = (data as unknown as { levels: LevelDef[] }[]).flatMap((w) => w.levels);
let ng = 0;
const c = { seed: 0, unique: 0, brute: 0, logic: 0, rule: 0, hint: 0, wrong: 0 };
const tiers = [0, 0, 0, 0];
const seen = new Set<string>();
const t0 = Date.now();
let maxHints = 0;
const sizes = new Set<string>();
const islands: number[] = [];

for (const l of ALL) {
  const wi = Number(l.id.split('-')[0]) - 1;
  const ws = WORLDS[wi]!;
  const bad: string[] = [];
  const p = buildPuzzle(l);
  const sol = solutionOf(p, l);
  sizes.add(`${l.w}x${l.h}`);
  islands.push(l.isl.length);
  if (l.w !== ws.w || l.h !== ws.h) bad.push('盤の寸法がワールドと違う');
  if (l.isl.length < ws.nMin || l.isl.length > ws.nMax) bad.push('島の数が範囲外');
  if (l.isl.some(([x, y, n]) => x < 0 || y < 0 || x >= l.w || y >= l.h || n < 1 || n > 8)) bad.push('島の座標か数字が範囲外');
  if (l.sol.some(([a, b]) => !p.edges.some((e) => e.a === a && e.b === b))) bad.push('解の橋が、となり合う島の線にない');
  // 1 決定性
  const again = make(l.seed, ws);
  if (again && JSON.stringify(again.isl) === JSON.stringify(l.isl) && JSON.stringify(again.sol) === JSON.stringify(l.sol)) c.seed++;
  else bad.push('シードから作り直すと違う面になる');
  // 2 唯一解（2 方式）
  const cs = countSolutions(p, 2);
  if (cs.count === 1 && cs.first!.join() === Array.from(sol).join()) c.unique++;
  else bad.push(`solver の探索で解が ${cs.count} 通り（または保存した解と違う）`);
  const bc = bruteCount(l.isl, 2);
  const brSol = (bc.first ?? []).map((t) => t.join()).sort().join('|');
  const mySol = l.sol.map((t) => t.join()).sort().join('|');
  if (bc.count === 1 && brSol === mySol) c.brute++;
  else bad.push(`全探索で解が ${bc.count} 通り（または保存した解と違う）`);
  // 3 論理だけで解ける
  const lg = logicSolve(p);
  if (!lg.solved) bad.push('論理だけでは解けない（推測が要る）');
  else if (Array.from(lg.state.lo).join() !== Array.from(sol).join()) bad.push('論理の結果が解と違う');
  else if (lg.tier !== l.tier || lg.t2 !== l.t2 || lg.t3 !== l.t3) bad.push(`段階の記録が古い（保存 ${l.tier}/${l.t2}/${l.t3}、実測 ${lg.tier}/${lg.t2}/${lg.t3}）`);
  else {
    c.logic++;
    tiers[lg.tier]!++;
  }
  // 4 解がルールを満たす
  if (analyze(p, sol).win) c.rule++;
  else bad.push('解がルールを満たさない');
  // 5 ヒントだけで完走
  const cnt = new Uint8Array(p.edges.length);
  let done = false;
  let steps = 0;
  for (; steps < 200; steps++) {
    if (cnt.every((v, k) => v === sol[k])) { done = true; break; }
    const h = hintFor(p, cnt, sol);
    if (!h || h.kind !== 'ded') break;
    if (h.value <= cnt[h.edge]! || h.value > sol[h.edge]!) { bad.push('ヒントが解と食い違う'); break; }
    cnt[h.edge] = h.value;
  }
  if (done) { c.hint++; maxHints = Math.max(maxHints, steps); }
  else bad.push('ヒントだけでは最後まで進めない');
  // まちがった橋は最初に指摘される
  const wrongK = p.edges.findIndex((_, k) => sol[k] === 0);
  const w = new Uint8Array(p.edges.length);
  if (wrongK >= 0) {
    w[wrongK] = 1;
    const hw = hintFor(p, w, sol);
    if (hw && hw.kind === 'wrong' && hw.edge === wrongK) c.wrong++;
    else bad.push('まちがいを指摘しない');
  } else c.wrong++;
  const key = JSON.stringify(l.isl);
  if (seen.has(key)) bad.push('重複');
  seen.add(key);
  if (bad.length) {
    ng++;
    console.log(`NG ${l.id}: ${bad.join(' / ')}`);
  }
}
const n = ALL.length;
console.log(`${n} 面 | シードから再現 ${c.seed}/${n} | 唯一解（solver）${c.unique}/${n} | 唯一解（全探索・別実装）${c.brute}/${n} | 論理だけで解ける ${c.logic}/${n} | 解がルール通り ${c.rule}/${n} | ヒントで完走 ${c.hint}/${n}（最大 ${maxHints} 手）| 誤り指摘 ${c.wrong}/${n}`);
console.log(`必要な段階 1:${tiers[1]} 2:${tiers[2]} 3:${tiers[3]} | 盤 ${[...sizes].join(' ')} | 島 ${Math.min(...islands)}〜${Math.max(...islands)} | NG ${ng}（${Date.now() - t0}ms）`);
process.exit(ng ? 1 : 0);
