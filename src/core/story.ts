/** 物語の進み具合とアイテム（純ロジック）。物語の正典は docs/story/ */

/** ガルムの呪いを解く 3 つ: ペンダント・書・旗 */
export const GARUM_ITEMS = ['pendant', 'book', 'flag'] as const;
/** ザルバの黒い霧の守りを破る 3 つ: 水・鈴・石 */
export const ZARUBA_ITEMS = ['water', 'bell', 'stone'] as const;
export type ItemId = (typeof GARUM_ITEMS)[number] | (typeof ZARUBA_ITEMS)[number];

/** ガルムの結末が分かれるステージ。これより後は真相を見た後の話 */
export const TRUTH_STAGE = 'stage10';
export const LAST_STAGE = 'stage20';

/** 初め／10 をクリア（アイテム不足）／真相の後／20 をクリア */
export const STORY_PHASES = ['start', 'falseEnd', 'truth', 'end'] as const;
export type StoryPhase = (typeof STORY_PHASES)[number];

export function hasAllGarumItems(items: Iterable<string>): boolean {
  const has = new Set(items);
  return GARUM_ITEMS.every((id) => has.has(id));
}
