/** 物語の進み具合とアイテム（純ロジック）。物語の正典は docs/story/ */

import { GARUM_ITEMS, ITEM_IDS, STORY_PHASES, ZARUBA_ITEMS } from '../engine/schema/stage-events';
import type { ItemId, StoryPhase, TalkWhen } from '../engine/schema/stage-events';

export { GARUM_ITEMS, ITEM_IDS, STORY_PHASES, ZARUBA_ITEMS };
export type { ItemId, StoryPhase };

/** ガルムの結末が分かれるステージ。これより後は真相を見た後の話 */
export const TRUTH_STAGE = 'stage10';
export const LAST_STAGE = 'stage20';

export function hasAllGarumItems(items: Iterable<string>): boolean {
  const has = new Set(items);
  return GARUM_ITEMS.every((id) => has.has(id));
}

/** 持っているザルバ用のアイテムの数（黒い霧の守りの弱まり方を決める） */
export function zarubaItemCount(items: Iterable<string>): number {
  const has = new Set(items);
  return ZARUBA_ITEMS.filter((id) => has.has(id)).length;
}

export function hasAllZarubaItems(items: Iterable<string>): boolean {
  return zarubaItemCount(items) === ZARUBA_ITEMS.length;
}

/** 会話の条件を見るための状況。セーブから作る（save/progression.ts の talkContextOf） */
export type TalkContext = { phase: StoryPhase; members: ReadonlySet<string>; items: ReadonlySet<string> };

/** 行を出すか。visitor は村を訪れた仲間（村の talk でなければ null）、visit は戦わずに訪ねたか */
export function matchesWhen(when: TalkWhen | undefined, ctx: TalkContext, visitor: string | null, visit = false): boolean {
  if (when === undefined) return true;
  if (when.phase && !when.phase.includes(ctx.phase)) return false;
  if (when.member && !when.member.every((id) => ctx.members.has(id))) return false;
  if (when.notMember && when.notMember.some((id) => ctx.members.has(id))) return false;
  if (when.notItem && when.notItem.some((id) => ctx.items.has(id))) return false;
  if (when.garumItems && (when.garumItems === 'all') !== hasAllGarumItems(ctx.items)) return false;
  if (when.zarubaItems && (when.zarubaItems === 'all') !== hasAllZarubaItems(ctx.items)) return false;
  if (when.visitor && (visitor === null || !when.visitor.includes(visitor))) return false;
  if (when.notVisitor && visitor !== null && when.notVisitor.includes(visitor)) return false;
  if (when.visit !== undefined && when.visit !== visit) return false;
  return true;
}
