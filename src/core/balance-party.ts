/**
 * バランステストの編成と、想定レベルのセーブ（純ロジック）。
 * 実際の遊び手は色々な仲間を使うので、編成はシードでランダムに選ぶ。
 */
import type { Registry } from '../engine/registry';
import type { StageDef } from '../engine/schema';
import { MAX_PARTY } from './constants';
import { makeRng, nextFloat } from './rng';
import { lockedIds, sortieCandidates } from './sortie';

/**
 * そのステージの出撃をシードで選ぶ。外せない仲間（lockedIds）と、そのステージの説得役
 * （候補にいるときだけ。いなければ強制しない）を必ず入れ、残りの候補を Fisher–Yates で並べ替えて
 * MAX_PARTY 人まで足す。候補が MAX_PARTY 人以下なら全員。返す並びは sortieCandidates の並び
 */
export function randomSortie(reg: Registry, stage: StageDef, members: readonly string[], seed: number): string[] {
  const candidates = sortieCandidates(reg, stage, members);
  if (candidates.length <= MAX_PARTY) return candidates;

  const must = [...lockedIds(stage), ...stage.persuasions.map((p) => p.persuader)];
  const picked: string[] = [];
  for (const id of must) {
    if (candidates.includes(id) && !picked.includes(id) && picked.length < MAX_PARTY) picked.push(id);
  }

  const rest = candidates.filter((id) => !picked.includes(id));
  const rng = makeRng(seed);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(nextFloat(rng) * (i + 1));
    [rest[i], rest[j]] = [rest[j]!, rest[i]!];
  }
  picked.push(...rest.slice(0, MAX_PARTY - picked.length));
  return candidates.filter((id) => picked.includes(id));
}
