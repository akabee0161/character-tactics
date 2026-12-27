import { xpRateOf } from '../core/growth';
import { applyXp } from '../core/progress';
import type { Registry } from '../engine/registry';
import type { StageDef } from '../engine/schema/stage';
import type { BattleState,CharProgress, StatBonus } from '../core/types';
import { GARUM_ITEMS, ITEM_IDS, LAST_STAGE, TRUTH_STAGE, ZARUBA_ITEMS, hasAllGarumItems } from '../core/story';
import type { ItemId, StoryPhase, TalkContext } from '../core/story';
import { pickVisitTalk, talkKey, visitKey } from '../core/dialogue';
import { partyIds } from '../core/party';
import type { SaveData } from './save';

export function isStageUnlocked(reg: Registry, save: SaveData, index: number): boolean {
  if (index < 0 || index >= reg.stages.length) return false;
  if (index === 0) return true;
  const prev = reg.stages[index - 1];
  if (prev === undefined || !save.clearedStageIds.includes(prev.id)) return false;
  // 10 の次は、真相の結末を見るまで開かない
  return prev.id !== TRUTH_STAGE || save.truthSeen;
}

/** ステージ選択に出す枠の数（先頭から）。真相を見るまでは、続きがあることを見せない */
export function visibleStageCount(reg: Registry, save: SaveData): number {
  if (save.truthSeen) return reg.stages.length;
  const last = reg.stages.findIndex((s) => s.id === TRUTH_STAGE);
  return last < 0 ? reg.stages.length : last + 1;
}

/** 物語の進み具合。会話の条件が読む */
export function storyPhase(save: SaveData): StoryPhase {
  if (save.clearedStageIds.includes(LAST_STAGE)) return 'end';
  if (save.truthSeen) return 'truth';
  return save.clearedStageIds.includes(TRUTH_STAGE) ? 'falseEnd' : 'start';
}

/** 不足の結末の後にアイテムが 3 つそろい、10 にもう一度勝てば真相が開く所か */
export function shouldReturnToTruth(save: SaveData): boolean {
  return storyPhase(save) === 'falseEnd' && hasAllGarumItems(save.items);
}

/** ステージ選択に「だいじなもの」の枠を出すか。最初の 1 つを取るか、10 をクリアするまでは、集める物があることを見せない */
export function showsKeyItems(save: SaveData): boolean {
  return save.items.length > 0 || storyPhase(save) !== 'start';
}

/** 「だいじなもの」の枠に並べる物。真相を見るまでは、続きに要る物があることを見せない */
export function keyItems(save: SaveData): readonly ItemId[] {
  return save.truthSeen ? ITEM_IDS : GARUM_ITEMS;
}

/**
 * 今、押すと仲間の話が読める枠。10 をアイテム不足でクリアした後は足りないガルム用の物（そろえば 3 つとも、10 へもう一度行く話）、
 * ザルバに会った（20 の開始の会話を読んだ）後は足りないザルバ用の物
 */
export function hintedItems(save: SaveData): readonly ItemId[] {
  const missing = (ids: readonly ItemId[]): ItemId[] => ids.filter((id) => !save.items.includes(id));
  if (storyPhase(save) === 'falseEnd') return shouldReturnToTruth(save) ? GARUM_ITEMS : missing(GARUM_ITEMS);
  if (save.truthSeen && save.readTalks.some((key) => key.startsWith(`${LAST_STAGE}/intro`))) return missing(ZARUBA_ITEMS);
  return [];
}

/** 会話の条件を見るための状況。joined・found はこの戦闘で加わった仲間と拾ったアイテム（まだセーブに無い） */
export function talkContextOf(
  reg: Registry, save: SaveData, joined: readonly string[] = [], found: readonly ItemId[] = [],
): TalkContext {
  return {
    phase: storyPhase(save),
    members: new Set(partyIds(reg, [...save.members, ...joined])),
    items: new Set([...save.items, ...found]),
  };
}

/**
 * 開始の会話の「飛ばす」を出せるか。同じ中身を読んだことがあり、かつ開始時の加入の会話（joins）がすべて読み終わっている（仲間になっている）こと。
 * 未読の加入の会話は導入につながっているので、飛ばすと仲間の加入を見ずに済んでしまう
 */
export function canSkipIntro(save: SaveData, stage: StageDef, ctx: TalkContext): boolean {
  return save.readTalks.includes(talkKey(stage, 'intro', ctx)) && stage.joins.every((j) => save.members.includes(j.unitId));
}

/** 変化がなければ同じ参照を返す。呼び出し側が無駄な writeSave をしなくて済む */
export function markTalkRead(save: SaveData, key: string): SaveData {
  if (save.readTalks.includes(key)) return save;
  return { ...save, readTalks: [...save.readTalks, key] };
}

/** 戦わずに村をたずねられるか（クリア済みで、村がある） */
export function canVisit(save: SaveData, stage: StageDef): boolean {
  return stage.villages.length > 0 && save.clearedStageIds.includes(stage.id);
}

function visitUnreadBy(reg: Registry, save: SaveData, stage: StageDef, villageId: string, who: string): boolean {
  const ctx = talkContextOf(reg, save);
  return pickVisitTalk(reg, stage, villageId, who, ctx).length > 0 && !save.readTalks.includes(visitKey(stage, villageId, who, ctx));
}

/**
 * 戦わずに村をたずねるときに村人と話す仲間。ガルムだけは会話が違うので、仲間にいれば、まずガルムが 1 度たずねる。
 * 読んだ後はロラン（ガルムのままだと、進み具合で変わる話やアイテムのうわさを聞けなくなる）
 */
export function visitCaller(reg: Registry, save: SaveData, stage: StageDef, villageId: string): string {
  return save.members.includes('ally17') && visitUnreadBy(reg, save, stage, villageId, 'ally17') ? 'ally17' : 'roran';
}

/** 村に、まだ読んでいない会話があるか */
export function visitUnread(reg: Registry, save: SaveData, stage: StageDef, villageId: string): boolean {
  return visitUnreadBy(reg, save, stage, villageId, visitCaller(reg, save, stage, villageId));
}

export type XpGain = {
  id: string;
  before: CharProgress;
  after: CharProgress;
  leveledUp: boolean;
  /** このステージで仲間に加わった（リザルトで「仲間に 加わった！」と出す） */
  joined: boolean;
};

function hasBonus(b: StatBonus): boolean {
  return b.maxHp > 0 || b.power > 0 || b.guard > 0 || b.speed > 0 || b.resist > 0;
}

/** 今回のクリアの時間と、一番速い記録。best は書き換えた後の値、isRecord は初めてか前より速いとき */
export type ClearRecord = {
  seconds: number; best: number; prevBest: number | null; isRecord: boolean;
  /** 守り切るステージ: 今回倒れた仲間の数、記録（少ない方。書き換えた後）、前の記録、更新したか。それ以外は 0・null・null・false */
  fallen: number; bestFallen: number | null; prevBestFallen: number | null; isFallenRecord: boolean;
};

export type StageResult = { save: SaveData; gains: XpGain[]; clear: ClearRecord };

export function applyStageClear(
  reg: Registry,
  save: SaveData,
  stageId: string,
  battle: BattleState,
): StageResult {
  const units: Record<string, CharProgress> = { ...save.units };
  const gains: XpGain[] = [];

  // 経験値はステージ中に確定済み。ここでやるのは確定した進行の書き戻しと、
  // 退場していない仲間へのクリアボーナス
  for (const u of battle.units) {
    if (u.side !== 'player') continue;
    const before = save.units[u.defId] ?? { level: 1, xp: 0 };
    const base: CharProgress = hasBonus(u.statBonus)
      ? { level: u.level, xp: u.xp, bonus: { ...u.statBonus } }
      : { level: u.level, xp: u.xp };
    const after = u.retired ? base : applyXp(base, Math.floor(reg.growth.clearXp * xpRateOf(reg, u.defId) + 1e-9), reg.growth);
    units[u.defId] = after;
    gains.push({ id: u.defId, before, after, leveledUp: after.level > before.level, joined: battle.joined.includes(u.defId) });
  }

  // 場に出なかった仲間にも、加わったときのレベルで記録を作る（無いとレベル 1 に戻る）。
  // セーブには未加入の仲間も初期値（レベル 1・経験値 0）で入っているので、初期値のままなら書き換える
  for (const b of battle.benchedRecruits) {
    const cur = units[b.defId];
    if (!cur || (cur.level === 1 && cur.xp === 0 && cur.bonus === undefined)) {
      units[b.defId] = { level: b.level, xp: 0 };
    }
  }

  // 場に出なかった加入者のリザルト表示。リザルトの枠は 8 件なので、加入の表示を先頭に並べて切り捨てられないようにする
  for (const b of battle.benchedRecruits) {
    const rec = { level: b.level, xp: 0 };
    gains.unshift({ id: b.defId, before: rec, after: { ...rec }, leveledUp: false, joined: true });
  }

  // 一番速い記録。勝ったときだけここを通るので、負けた回の時間は残らない
  const seconds = battle.time;
  const prevBest = save.bestTimes[stageId] ?? null;
  const isRecord = prevBest === null || seconds < prevBest;
  const best = isRecord ? seconds : prevBest;

  // 守り切るステージは、倒れた仲間の数で評価する（加わった仲間も数える）
  const isSurvive = reg.stages.find((s) => s.id === stageId)?.victory.type === 'survive';
  const fallen = isSurvive ? battle.units.filter((u) => u.side === 'player' && u.retired).length : 0;
  const prevBestFallen = isSurvive ? (save.bestFallen[stageId] ?? null) : null;
  const isFallenRecord = isSurvive && (prevBestFallen === null || fallen < prevBestFallen);
  const bestFallen = isSurvive ? (isFallenRecord ? fallen : prevBestFallen) : null;

  return {
    clear: { seconds, best, prevBest, isRecord, fallen, bestFallen, prevBestFallen, isFallenRecord },
    save: {
      ...save,
      bestTimes: isRecord ? { ...save.bestTimes, [stageId]: seconds } : save.bestTimes,
      bestFallen: isFallenRecord ? { ...save.bestFallen, [stageId]: fallen } : save.bestFallen,
      clearedStageIds: save.clearedStageIds.includes(stageId)
        ? save.clearedStageIds
        : [...save.clearedStageIds, stageId],
      units,
      members: [...save.members, ...battle.joined.filter((id) => !save.members.includes(id))],
      claimed: [...save.claimed, ...battle.claimed.filter((id) => !save.claimed.includes(id))],
      // 20 に勝ったら 6 つともそろった扱い（読み込み直したときの save.ts の reconcileStory と同じ）
      items: ITEM_IDS.filter((id) => stageId === LAST_STAGE || save.items.includes(id) || battle.itemsFound.includes(id)),
      // 10 の結末は、勝った時点の所持で決まる（10 の中では手に入らない）
      truthSeen: save.truthSeen || (stageId === TRUTH_STAGE && hasAllGarumItems(save.items)),
    },
    gains,
  };
}
