/**
 * バランステストの編成と、想定レベルのセーブ（純ロジック）。
 * 実際の遊び手は色々な仲間を使うので、編成はシードでランダムに選ぶ。
 */
import type { Registry } from '../engine/registry';
import type { StageDef } from '../engine/schema/stage';
import { makeRng, nextFloat } from '../core/rng';
import { partyIds } from '../core/party';
import { lockedIds, sortieCandidates, sortieLimit } from '../core/sortie';
import { newSave } from '../save/save';
import type { SaveData } from '../save/save';

/**
 * そのステージの出撃をシードで選ぶ。外せない仲間（lockedIds）・そのステージの説得役・victory.by で指定された仲間を
 * （候補にいるときだけ。いなければ強制しない）必ず入れ（その数が 出撃の上限（sortieLimit）を超えるならエラー）、残りの候補を Fisher–Yates で並べ替えて
 * 上限まで足す。候補が上限以下なら全員。返す並びは sortieCandidates の並び
 */
export function randomSortie(reg: Registry, stage: StageDef, members: readonly string[], seed: number): string[] {
  const candidates = sortieCandidates(reg, stage, members);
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
 * stage に想定レベルで挑むときのセーブ。仲間は membersBefore、前のステージは全部クリア済み。
 * 仲間全員のレベルを level + d（d はシードで −1・0・+1 から選ぶ。下限 1・上限 maxLevel）、経験値 0 にする
 */
export function expectedSave(reg: Registry, stage: StageDef, level: number, seed: number): SaveData {
  const save = newSave(reg);
  save.members = membersBefore(reg, stage);
  for (const s of reg.stages) {
    if (s.id === stage.id) break;
    save.clearedStageIds.push(s.id);
  }
  const rng = makeRng(seed);
  for (const id of partyIds(reg, save.members)) {
    const d = Math.floor(nextFloat(rng) * 3) - 1;
    save.units[id] = { level: Math.max(1, Math.min(reg.growth.maxLevel, level + d)), xp: 0 };
  }
  return save;
}
