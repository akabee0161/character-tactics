/** 物語の進み具合とアイテム（純ロジック）。物語の正典は docs/story/ */

import { STORY_PHASES } from '../engine/schema/stage-events';
import type { StoryPhase, TalkWhen } from '../engine/schema/stage-events';

export { STORY_PHASES };
export type { StoryPhase };

/** ガルムの呪いを解く 3 つ: ペンダント・書・旗 */
export const GARUM_ITEMS = ['pendant', 'book', 'flag'] as const;
/** ザルバの黒い霧の守りを破る 3 つ: 水・鈴・石 */
export const ZARUBA_ITEMS = ['water', 'bell', 'stone'] as const;
export type ItemId = (typeof GARUM_ITEMS)[number] | (typeof ZARUBA_ITEMS)[number];

/** ガルムの結末が分かれるステージ。これより後は真相を見た後の話 */
export const TRUTH_STAGE = 'stage10';
export const LAST_STAGE = 'stage20';


export function hasAllGarumItems(items: Iterable<string>): boolean {
  const has = new Set(items);
  return GARUM_ITEMS.every((id) => has.has(id));
}

/** 会話の条件を見るための状況。セーブから作る（save/progression.ts の talkContextOf） */
export type TalkContext = { phase: StoryPhase; members: ReadonlySet<string>; items: ReadonlySet<string> };

/** 行を出すか。visitor は村を訪れた仲間（村の talk でなければ null） */
export function matchesWhen(when: TalkWhen | undefined, ctx: TalkContext, visitor: string | null): boolean {
  if (when === undefined) return true;
  if (when.phase && !when.phase.includes(ctx.phase)) return false;
  if (when.member && !when.member.every((id) => ctx.members.has(id))) return false;
  if (when.garumItems && (when.garumItems === 'all') !== hasAllGarumItems(ctx.items)) return false;
  if (when.visitor && (visitor === null || !when.visitor.includes(visitor))) return false;
  if (when.notVisitor && visitor !== null && when.notVisitor.includes(visitor)) return false;
  return true;
}
