/**
 * バランステストの編成と、想定レベルのセーブ（純ロジック）。
 * 実際の遊び手は色々な仲間を使うので、編成はシードでランダムに選ぶ。
 */
import type { Registry } from '../engine/registry';
import type { StageDef } from '../engine/schema/stage';
import { makeRng, nextFloat } from '../core/rng';
import { partyIds } from '../core/party';
import { lockedIds, sortieCandidates, sortieLimit } from '../core/sortie';
import { GARUM_ITEMS, ITEM_IDS, TRUTH_STAGE } from '../core/story';
import { newSave } from '../save/save';
import type { SaveData } from '../save/save';

/**
 * 測るボットの編成にだけ入れない仲間（ゲームでは出撃できる）。
 * ステージ 19 のピコは、折り返しの壁を飛び越えて約 8 秒でゴールに着ける。人が使うのは遊びのうちなので
 * 塞がず（2026-12-25 依頼者）、難しさの数字が乱れないようボットだけが使わない
 */
export const BOT_EXCLUDED: Readonly<Record<string, readonly string[]>> = { stage19: ['ally11'] };

/**
 * そのステージの出撃をシードで選ぶ。BOT_EXCLUDED の仲間は候補から外す。外せない仲間（lockedIds）・そのステージの説得役・victory.by で指定された仲間を
 * （候補にいるときだけ。いなければ強制しない）必ず入れ（その数が 出撃の上限（sortieLimit）を超えるならエラー）、残りの候補を Fisher–Yates で並べ替えて
 * 上限まで足す。候補が上限以下なら全員。返す並びは sortieCandidates の並び
 */
export function randomSortie(reg: Registry, stage: StageDef, members: readonly string[], seed: number): string[] {
  const excluded = BOT_EXCLUDED[stage.id] ?? [];
  const candidates = sortieCandidates(reg, stage, members).filter((id) => !excluded.includes(id));
  const limit = sortieLimit(stage);
  if (candidates.length <= limit) return candidates;

  const must = [...lockedIds(stage), ...stage.persuasions.map((p) => p.persuader)];
  if (stage.victory.type === 'reach' && stage.victory.by !== 'any') must.push(stage.victory.by);
  const picked = [...new Set(must)].filter((id) => candidates.includes(id));
  if (picked.length > limit) {
    throw new Error(`必ず出す仲間が ${picked.length} 人で、出撃の上限 ${limit} 人を超えています: ${stage.id}（${picked.join(', ')}）`);
  }

  const rest = candidates.filter((id) => !picked.includes(id));
  const rng = makeRng(seed);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(nextFloat(rng) * (i + 1));
    [rest[i], rest[j]] = [rest[j]!, rest[i]!];
  }
  picked.push(...rest.slice(0, limit - picked.length));
  return candidates.filter((id) => picked.includes(id));
}

/**
 * stage より前（reg.stages の並びで前）のステージで加わる仲間の ID。
 * ステージの並び → 各ステージ内は joins → 加入の村 → persuasions の順、重複なし
 */
export function membersBefore(reg: Registry, stage: StageDef): string[] {
  const out: string[] = [];
  const add = (id: string): void => {
    if (!out.includes(id)) out.push(id);
  };
  for (const s of reg.stages) {
    if (s.id === stage.id) break;
    for (const j of s.joins) add(j.unitId);
    for (const v of s.villages) if (v.effect.type === 'recruit') add(v.effect.recruit.unitId);
    for (const p of s.persuasions) add(p.unitId);
  }
  return out;
}

/**
 * 通しの測定を始めるセーブ。測るボットはアイテムを取りに行かないので、6 つとも持たせておく
 * （ステージ 10 に勝つと真相を見た扱いになり、20 のザルバは霧の守りが無い。11 以降を、集めた遊び手と同じ状態で測れる）
 */
export function throughStartSave(reg: Registry): SaveData {
  return { ...newSave(reg), items: [...ITEM_IDS] };
}

/**
 * stage に想定レベルで挑むときのセーブ。仲間は membersBefore、前のステージは全部クリア済み。
 * 真相の後は、ガルム用の 3 つと、前のステージにあるザルバ用のアイテムを持っている扱い。
 * 仲間全員のレベルを level + d（d はシードで −1・0・+1 から選ぶ。下限 1・上限 maxLevel）、経験値 0 にする
 */
export function expectedSave(reg: Registry, stage: StageDef, level: number, seed: number): SaveData {
  const save = newSave(reg);
  save.members = membersBefore(reg, stage);
  for (const s of reg.stages) {
    if (s.id === stage.id) break;
    save.clearedStageIds.push(s.id);
    // 10 より先へ進んでいるなら、ガルムの呪いを解いて真相を見た後
    if (s.id === TRUTH_STAGE) {
      save.truthSeen = true;
      save.items = [...GARUM_ITEMS];
    }
    if (save.truthSeen) save.items = ITEM_IDS.filter((id) => save.items.includes(id) || s.items.some((i) => i.id === id));
  }
  const rng = makeRng(seed);
  for (const id of partyIds(reg, save.members)) {
    const d = Math.floor(nextFloat(rng) * 3) - 1;
    save.units[id] = { level: Math.max(1, Math.min(reg.growth.maxLevel, level + d)), xp: 0 };
  }
  return save;
}
