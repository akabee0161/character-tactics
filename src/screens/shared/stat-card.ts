import { skillChips } from '../../core/skill-chips';
import { statsForLevel } from '../../core/state';
import type { AttackKind, CharProgress, StatKey, Unit, UnitStats } from '../../core/types';
import { lookupDef } from '../../engine/registry';
import type { Registry } from '../../engine/registry';
import type { StageDef } from '../../engine/schema/stage';
import type { Chip } from '../../engine/schema/data-files';
import type { EnemyDef, UnitDef } from '../../engine/schema/units';
import type { SaveData } from '../../save/save';
import type { XpGain } from '../../save/progression';

/** 札に並べる能力の順 */
export const STAT_ORDER: readonly StatKey[] = ['maxHp', 'power', 'guard', 'resist', 'speed'];
export const STAT_LABEL: Record<StatKey, string> = {
  maxHp: 'HP', power: '攻撃力', guard: '守備', resist: '魔法防御', speed: '速さ',
};

/**
 * 能力の名前。魔法で攻撃するユニット（仲間も敵も）は、攻撃力（power）を「魔力」、回復専門のユニットは「回復力」と呼ぶ。
 * 中身は同じ power で、別のパラメータではない
 */
export function statLabel(key: StatKey, attack: AttackKind): string {
  if (key === 'power' && attack === 'magic') return '魔力';
  if (key === 'power' && attack === 'heal') return '回復力';
  return STAT_LABEL[key];
}
/** 棒の長さの上限。仲間と敵で共通（同じ物差しで比べられるように）。上限レベル（growth.json の maxLevel）の仲間と、各ステージの敵が収まる値 */
export const BAR_MAX: Record<StatKey, number> = { maxHp: 190, power: 70, guard: 70, resist: 60, speed: 100 };

/** 攻撃が何で減るか（heal は攻撃せず仲間を治す）。guard は相手の守備、resist は魔法防御、pierce は守備を無視（斧） */
export type AttackNote = 'guard' | 'resist' | 'pierce' | 'heal';
/** ユニットの特徴。飛行（水や壁の上を越える）と、矢のダメージの上限（盾）。斧は AttackNote の pierce で分かる */
export type Trait = { type: 'flying' } | { type: 'bowCap'; cap: number };

export type StatCard = {
  defId: string;
  name: string;
  /** 仲間も敵も持つ（敵はそのステージの enemyLevel）。持たない札は null */
  level: number | null;
  /** 敵だけ。ステージに出る数。仲間は null */
  count: number | null;
  attack: AttackKind;
  range: number;
  note: AttackNote;
  stats: UnitStats;
  /** レベルアップの札だけ。上がる前の値と見出しのレベル */
  before: { level: number; stats: UnitStats } | null;
  skill: { label: string; chips: Chip[] } | null;
  traits: Trait[];
  /** レベルアップのカードだけ。その仲間のレベルアップのセリフ。無ければ null */
  line: string | null;
};

export type StageEnemy = { defId: string; name: string; count: number };

function defOf(reg: Registry, defId: string): UnitDef | EnemyDef {
  const def = lookupDef(reg, defId);
  if (!def) throw new Error(`札を 作れない: 定義が ない id ${defId}`);
  return def;
}

/** power はそのユニットの攻撃力（魔力）。技の記号の {damage}・{heal} に足す */
function skillOf(reg: Registry, skillId: string | null, power: number): StatCard['skill'] {
  if (skillId === null) return null;
  const skill = reg.skills.get(skillId);
  return skill ? { label: skill.label, chips: skillChips(skill, power, reg.growth.hpScale) } : null;
}

function traitsOf(flying: boolean, bowDamageCap: number | null): Trait[] {
  const out: Trait[] = [];
  if (flying) out.push({ type: 'flying' });
  if (bowDamageCap !== null) out.push({ type: 'bowCap', cap: bowDamageCap });
  return out;
}

function capOf(def: UnitDef | EnemyDef): number | null {
  return 'bowDamageCap' in def ? def.bowDamageCap : null;
}

function baseCard(def: UnitDef | EnemyDef, stats: UnitStats, skill: StatCard['skill']): StatCard {
  return {
    defId: def.id, name: def.name, level: null, count: null,
    attack: def.attack, range: def.range, note: noteOf(def.attack, def.ignoresGuard), stats, before: null, skill,
    traits: traitsOf(def.flying === true, capOf(def)), line: null,
  };
}

function progressStats(reg: Registry, def: UnitDef | EnemyDef, p: CharProgress): UnitStats {
  return statsForLevel(def, p.level, reg.growth.hpScale, p.bonus);
}

/** ステージ選択の仲間の札。セーブのレベルと、セーブに残った能力の加算から出す */
export function allyCardFromSave(reg: Registry, save: SaveData, defId: string): StatCard {
  const def = defOf(reg, defId);
  const p = save.units[defId] ?? { level: 1, xp: 0 };
  const stats = progressStats(reg, def, p);
  return { ...baseCard(def, stats, skillOf(reg, def.skillId, stats.power)), level: p.level };
}

/** 配置の場面の札。場に出ているユニットの今の値 */
export function cardFromUnit(reg: Registry, unit: Unit, count: number | null): StatCard {
  const def = defOf(reg, unit.defId);
  const card = baseCard(def, {
    maxHp: unit.maxHp, power: unit.power, guard: unit.guard, resist: unit.resist, speed: unit.speed,
  }, skillOf(reg, unit.skillId, unit.power));
  return {
    ...card,
    level: unit.level,
    count,
    note: noteOf(unit.attack, unit.ignoresGuard),
    traits: traitsOf(unit.flying, unit.bowDamageCap),
  };
}

/** 敵の札。level はそのステージの enemyLevel（敵は戦闘の中では育たない） */
export function enemyCard(reg: Registry, defId: string, count: number, level: number): StatCard {
  const def = defOf(reg, defId);
  const stats = statsForLevel(def, level, reg.growth.hpScale);
  return { ...baseCard(def, stats, skillOf(reg, def.skillId, stats.power)), level, count };
}

/** ステージに出る敵を名前ごとにまとめる。並びは最初に出てきた順 */
export function stageEnemies(reg: Registry, stage: StageDef): StageEnemy[] {
  const rows = new Map<string, StageEnemy>();
  const add = (defId: string, n: number): void => {
    const name = defOf(reg, defId).name;
    const row = rows.get(name);
    if (row) row.count += n;
    else rows.set(name, { defId, name, count: n });
  };
  for (const e of stage.enemies) add(e.defId, 1);
  for (const w of stage.waves) for (const e of w.enemies) add(e.defId, 1);
  for (const p of stage.persuasions) add(p.foeId, 1);
  return [...rows.values()];
}

/** レベルアップの札。上がる前と後を持つ */
export function cardFromGain(reg: Registry, gain: XpGain): StatCard {
  const def = defOf(reg, gain.id);
  const stats = progressStats(reg, def, gain.after);
  return {
    ...baseCard(def, stats, skillOf(reg, def.skillId, stats.power)),
    level: gain.after.level,
    before: { level: gain.before.level, stats: progressStats(reg, def, gain.before) },
  };
}

/** 上がった能力だけを、札の並びで返す */
export function statGains(before: UnitStats, after: UnitStats): { key: StatKey; delta: number }[] {
  const out: { key: StatKey; delta: number }[] = [];
  for (const key of STAT_ORDER) {
    const delta = after[key] - before[key];
    if (delta > 0) out.push({ key, delta });
  }
  return out;
}

/** 棒の長さ（0〜1）。上限で止める */
export function barRatio(key: StatKey, value: number): number {
  return Math.min(1, Math.max(0, value / BAR_MAX[key]));
}

/** 定義と能力値から札を組む（レベル・数・前後は呼び出し側が足す） */
export function cardFromDef(reg: Registry, defId: string, stats: UnitStats): StatCard {
  const def = defOf(reg, defId);
  return baseCard(def, stats, skillOf(reg, def.skillId, stats.power));
}

/** 届くマスの数を棒で見せるときの、棒の数（一番遠い弓・魔法が収まる） */
export const REACH_MAX = 5;
const CELL_PX = 32;

/** 届く距離（px）を、マスの数（1〜REACH_MAX）に直す */
export function reachCells(range: number): number {
  return Math.min(REACH_MAX, Math.max(1, Math.round(range / CELL_PX)));
}

/** 斧は通常の近接・弓で守備を無視する */
function noteOf(attack: AttackKind, ignoresGuard: boolean): AttackNote {
  if (attack === 'heal') return 'heal';
  if (attack === 'magic') return 'resist';
  return ignoresGuard ? 'pierce' : 'guard';
}
