import type { Registry } from '../engine/registry';
import type { StorageLike } from '../save/save';

/** &allies=N の上限。過大な指定でページが起動しなくなるのを防ぐ（撮影で使うのは 18 人ほど） */
export const MAX_SHOT_ALLIES = 100;

/**
 * 撮影モード（?shot / ?shot=<種>）。乱数の種と時計を固定し、コマを手で進めて、毎回同じ絵を撮れるようにする。
 * `&allies=N` を付けると、撮影のときだけ既存の仲間の定義を写して仲間を N 人にする（16 人以上の画面を撮るため）
 */
export type ShotMode = { seed: number; allies: number | null };

export function parseShotMode(search: string): ShotMode | null {
  const params = new URLSearchParams(search);
  if (!params.has('shot')) return null;
  const raw = params.get('shot') ?? '';
  if (raw !== '' && !/^\d+$/.test(raw)) return null;
  const alliesRaw = params.get('allies');
  if (alliesRaw !== null && !/^\d+$/.test(alliesRaw)) return null;
  const allies = alliesRaw === null ? null : Number(alliesRaw);
  if (allies !== null && allies > MAX_SHOT_ALLIES) return null;
  return { seed: raw === '' ? 1 : Number(raw), allies };
}

/** 写して足す仲間の id。reg の仲間が total 人になるまで、shot-ally16 のように通し番号で付ける。足りていれば空 */
export function shotAllyIds(reg: Registry, total: number): string[] {
  const ids: string[] = [];
  for (let n = reg.units.size + 1; n <= total; n++) ids.push(`shot-ally${n}`);
  return ids;
}

/** 既存の仲間の定義を順に写して、仲間を total 人にした registry を返す（元は変えない）。撮影専用 */
export function withShotAllies(reg: Registry, total: number): Registry {
  const ids = shotAllyIds(reg, total);
  if (ids.length === 0) return reg;
  const base = [...reg.units.values()];
  const units = new Map(reg.units);
  ids.forEach((id, i) => {
    const src = base[i % base.length]!;
    units.set(id, { ...src, id, name: `${src.name}2` });
  });
  return { ...reg, units };
}

/**
 * 撮影のときの保存先。読むのは元の保存先から（撮影の台本が入れたセーブを読むため）、書いた物は手元に置くだけで元へは書かない。
 * 写した仲間の id（shot-ally*）が通常のセーブに残らないようにする
 */
export function shotStorage(base: StorageLike): StorageLike {
  const written = new Map<string, string>();
  return {
    getItem: (key) => written.get(key) ?? base.getItem(key),
    setItem: (key, value) => void written.set(key, value),
  };
}
