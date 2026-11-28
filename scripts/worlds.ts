// ワールドの定義。gen-levels.ts（面を作る）と audit.ts（シードから作り直して確かめる）が使う。
import type { Spec } from './gen-core.ts';

export interface WorldSpec extends Spec {
  name: string;
  trick: string;
  /** 面ごとに要る推論の段階の下限（8 面） */
  minTier: (1 | 2 | 3)[];
}

export const WORLDS: WorldSpec[] = [
  { name: 'ちいさな うみ', trick: '数字と、行ける先を 数えるだけ', w: 5, h: 5, nMin: 4, nMax: 6, maxTier: 1, minTier: [1, 1, 1, 1, 1, 1, 1, 1] },
  { name: 'いりえ', trick: '交差でふさがる道を 見のがさない', w: 6, h: 6, nMin: 7, nMax: 9, maxTier: 2, minTier: [1, 1, 1, 1, 1, 1, 2, 2] },
  { name: 'ぐんとう', trick: '輪が とじる橋は かけられない', w: 7, h: 7, nMin: 10, nMax: 13, maxTier: 2, minTier: [1, 1, 1, 2, 2, 2, 2, 2] },
  { name: 'おおきな うみ', trick: '一手先まで 読むと 決まる橋', w: 8, h: 8, nMin: 14, nMax: 17, maxTier: 3, minTier: [1, 2, 2, 2, 3, 3, 3, 3] },
  { name: 'ひろい かいいき', trick: '数えて、つないで、先を読む', w: 9, h: 9, nMin: 18, nMax: 22, maxTier: 3, minTier: [2, 2, 2, 3, 3, 3, 3, 3] },
];
