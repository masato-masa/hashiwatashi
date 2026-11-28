import data from './levels.json';
import type { LevelDef } from './engine.ts';

export interface WorldDef {
  id: string;
  name: string;
  trick: string;
  levels: LevelDef[];
}

export const WORLDS: WorldDef[] = (data as { name: string; trick: string; levels: LevelDef[] }[]).map((w, i) => ({
  id: `W${i + 1}`,
  name: w.name,
  trick: w.trick,
  levels: w.levels,
}));
export const ALL_LEVELS: LevelDef[] = WORLDS.flatMap((w) => w.levels);
export const getLevel = (id: string): LevelDef | undefined => ALL_LEVELS.find((l) => l.id === id);
export const nextLevelId = (id: string): string | null => {
  const i = ALL_LEVELS.findIndex((l) => l.id === id);
  return i >= 0 && i + 1 < ALL_LEVELS.length ? ALL_LEVELS[i + 1]!.id : null;
};
/** ★: ヒントを使わず 3、1〜2 回で 2、それ以上 1 */
export const starsFor = (hints: number): 1 | 2 | 3 => (hints === 0 ? 3 : hints <= 2 ? 2 : 1);
