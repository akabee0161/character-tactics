import { ATTACK_KINDS } from './base';
import type { AttackKind } from './base';
import { readSprites } from './sprites';
import type { Sprites } from './sprites';
import { fail, finish, makeCtx, requireArray, requireBoolean, requireEnum, requireNumber, requireNumberOrNull, requireObject, requireString } from './validate';
import type { Ctx, Validated } from './validate';

/**
 * 1 レベルあたりの伸び（0 以上の数。小数可）。能力 = 初めの値 + floor(伸び × (レベル − 1)) + 村のごほうび。
 * 速さ（speed）は移動の速さ（px/秒）なので、伸びは基本 0
 */
export type StatGrowth = { maxHp: number; power: number; guard: number; resist: number; speed: number };

export const STAT_GROWTH_KEYS = ['maxHp', 'power', 'guard', 'resist', 'speed'] as const;

/** 会話の文字送りの音の高さ。高さの値と鳴らし方は src/audio/ */
export const BLIP_KINDS = ['foe', 'elderMan', 'man', 'elderWoman', 'woman', 'child'] as const;
export type BlipKind = (typeof BLIP_KINDS)[number];

export type UnitDef = {
  id: string;
  name: string;
  role: string;
  /** false なら攻撃しない。狙われはする（同行 NPC） */
  combat: boolean;
  maxHp: number;
  power: number;
  guard: number;
  /** 魔法防御。魔法の攻撃のダメージから引く（近接と弓は guard） */
  resist: number;
  /** 通常の近接・弓の攻撃で相手の守備を 0 として計算する（斧）。JSON では省略でき、そのとき false */
  ignoresGuard: boolean;
  /** true なら歩けないマスの上も一直線に飛ぶ。JSON では省略でき、そのとき false */
  flying?: boolean;
  /** 入る経験値に掛ける倍率。0 より大きく 1 以下、省略時 1。レベルを上がりにくくする仲間に使う */
  xpRate?: number;
  attack: AttackKind;
  range: number;
  attackInterval: number;
  speed: number;
  /** 能力ごとの伸び方。必須（書き忘れで育たない仲間・敵ができるのを読み込みで止める） */
  growth: StatGrowth;
  skillId: string | null;
  color: string;
  /** 会話の音の高さ。持たない話し手は鳴らさない */
  blip?: BlipKind;
  sprites: Sprites;
};

/** ボスの大魔法。radius は丸の半径、interval は予告の間隔、warn は予告から落ちるまでの秒、power は威力 */
export type SpellDef = { radius: number; interval: number; warn: number; power: number };

export type MistGuard = readonly [number, number, number];

export type EnemyDef = UnitDef & {
  /** 予告してから落ちる大魔法。持たない敵は書かない */
  spell?: SpellDef;
  /**
   * 黒い霧の守り。ザルバ用のアイテムを 0・1・2 個持っているときに、入るダメージへ掛ける倍率（3 つで 1 倍）。
   * 持たない敵は書かない
   */
  mistGuard?: MistGuard;
  /** 撃破時に、とどめを刺したユニットへ与える経験値 */
  xpReward: number;
  /** 弓によるダメージの上限。null なら上限なし */
  bowDamageCap: number | null;
  /** この HP 割合を下回ると撤退する。null なら撤退しない */
  fleeAtHpRatio: number | null;
  /** 敵の種類。省略時は id。初対面の判定・会話の鍵に使う（同じ種類なら defId が違っても初対面は 1 回） */
  kind?: string;
};

function readStatGrowth(ctx: Ctx, v: unknown): StatGrowth {
  const out: StatGrowth = { maxHp: 0, power: 0, guard: 0, resist: 0, speed: 0 };
  const o = requireObject(ctx, 'growth', v);
  if (!o) return out;
  for (const key of STAT_GROWTH_KEYS) {
    out[key] = requireNumber(ctx, `growth.${key}`, o[key], { min: 0 }) ?? 0;
  }
  return out;
}

function readSpell(ctx: Ctx, v: unknown): SpellDef {
  const out: SpellDef = { radius: 1, interval: 2, warn: 1, power: 1 };
  const o = requireObject(ctx, 'spell', v);
  if (!o) return out;
  for (const key of ['radius', 'interval', 'warn', 'power'] as const) {
    const n = requireNumber(ctx, `spell.${key}`, o[key]);
    if (n !== null && n <= 0) fail(ctx, `spell.${key}`, '0 より 大きい かずが ひつよう');
    else if (n !== null) out[key] = n;
  }
  // 同じ長さ以上だと、前の丸が落ちる前に次の予告の時刻が来る
  if (out.warn >= out.interval) fail(ctx, 'spell.warn', 'interval より 小さい 秒が ひつよう');
  return out;
}

function readMistGuard(ctx: Ctx, v: unknown): MistGuard {
  const none: MistGuard = [1, 1, 1];
  const arr = requireArray(ctx, 'mistGuard', v);
  if (!arr) return none;
  if (arr.length !== 3) {
    fail(ctx, 'mistGuard', 'アイテムが 0・1・2 個のときの 倍率を 3 つ かく');
    return none;
  }
  const [a, b, c] = arr.map((x, i) => requireNumber(ctx, `mistGuard[${i}]`, x, { min: 0, max: 1 }) ?? 1) as [number, number, number];
  if (a > b || b > c) fail(ctx, 'mistGuard', 'アイテムが ふえたら 倍率は 小さくできない');
  return [a, b, c];
}

function readXpRate(ctx: Ctx, v: unknown): number {
  const n = requireNumber(ctx, 'xpRate', v, { max: 1 }) ?? 1;
  if (n <= 0) fail(ctx, 'xpRate', '0 より大きい かずが ひつよう');
  return n;
}

/** 省略できる。書いていなければ項目を付けない */
function readBlip(ctx: Ctx, v: unknown): { blip?: BlipKind } {
  if (v === undefined) return {};
  const blip = requireEnum(ctx, 'blip', v, BLIP_KINDS);
  return blip === null ? {} : { blip };
}

function readUnitFields(ctx: Ctx, o: Record<string, unknown>): UnitDef {
  return {
    id: requireString(ctx, 'id', o.id) ?? '',
    name: requireString(ctx, 'name', o.name) ?? '',
    role: requireString(ctx, 'role', o.role) ?? '',
    combat: requireBoolean(ctx, 'combat', o.combat) ?? false,
    maxHp: requireNumber(ctx, 'maxHp', o.maxHp, { min: 1 }) ?? 1,
    power: requireNumber(ctx, 'power', o.power, { min: 0 }) ?? 0,
    guard: requireNumber(ctx, 'guard', o.guard, { min: 0 }) ?? 0,
    resist: requireNumber(ctx, 'resist', o.resist, { min: 0 }) ?? 0,
    ignoresGuard: o.ignoresGuard === undefined ? false : (requireBoolean(ctx, 'ignoresGuard', o.ignoresGuard) ?? false),
    ...(o.xpRate === undefined ? {} : { xpRate: readXpRate(ctx, o.xpRate) }),
    ...(o.flying === undefined ? {} : { flying: requireBoolean(ctx, 'flying', o.flying) ?? false }),
    attack: requireEnum(ctx, 'attack', o.attack, ATTACK_KINDS) ?? 'melee',
    range: requireNumber(ctx, 'range', o.range, { min: 1 }) ?? 1,
    attackInterval: requireNumber(ctx, 'attackInterval', o.attackInterval, { min: 0.1 }) ?? 1,
    speed: requireNumber(ctx, 'speed', o.speed, { min: 0 }) ?? 0,
    growth: readStatGrowth(ctx, o.growth),
    skillId: o.skillId === null ? null : requireString(ctx, 'skillId', o.skillId),
    color: requireString(ctx, 'color', o.color) ?? '#000000',
    sprites: readSprites(ctx, o.sprites),
    ...readBlip(ctx, o.blip),
  };
}

export function validateUnitDef(file: string, raw: unknown): Validated<UnitDef> {
  const ctx = makeCtx(file);
  const o = requireObject(ctx, '', raw);
  if (!o) return { ok: false, errors: ctx.errors };
  for (const key of ['spell', 'mistGuard']) {
    if (o[key] !== undefined) fail(ctx, key, '仲間には かけない（敵だけの項目）');
  }
  return finish(ctx, readUnitFields(ctx, o));
}

export function validateEnemyDef(file: string, raw: unknown): Validated<EnemyDef> {
  const ctx = makeCtx(file);
  const o = requireObject(ctx, '', raw);
  if (!o) return { ok: false, errors: ctx.errors };
  // 仲間だけの項目。敵には効かない（xpRate は reg.units しか見ず、heal の敵は味方を攻撃しない）ので、黙って通さない
  if (o.xpRate !== undefined) fail(ctx, 'xpRate', '敵には かけない（仲間だけの項目）');
  if (o.attack === 'heal') fail(ctx, 'attack', 'heal は 仲間だけ');
  const base = readUnitFields(ctx, o);
  const def: EnemyDef = {
    ...base,
    xpReward: requireNumber(ctx, 'xpReward', o.xpReward, { min: 0, int: true }) ?? 0,
    bowDamageCap: requireNumberOrNull(ctx, 'bowDamageCap', o.bowDamageCap, { min: 1 }),
    fleeAtHpRatio: requireNumberOrNull(ctx, 'fleeAtHpRatio', o.fleeAtHpRatio, { min: 0, max: 1 }),
  };
  if (o.spell !== undefined) def.spell = readSpell(ctx, o.spell);
  if (o.mistGuard !== undefined) def.mistGuard = readMistGuard(ctx, o.mistGuard);
  if (o.kind !== undefined) {
    const kind = requireString(ctx, 'kind', o.kind);
    if (kind !== null) def.kind = kind;
  }
  return finish(ctx, def);
}

/**
 * 村人。会話の話し手になるだけで、戦場には出ない。顔だけを持つ（本番の絵に替えるときは PNG と name を直すだけ）。
 * ID は名前と関係ない npcNN
 */
export type NpcDef = {
  id: string; name: string; color: string; sprites: { face: string | null; faceSmall: string | null };
  blip?: BlipKind;
};

export function validateNpcDef(file: string, raw: unknown): Validated<NpcDef> {
  const ctx = makeCtx(file);
  const o = requireObject(ctx, '', raw);
  if (!o) return { ok: false, errors: ctx.errors };
  let face: string | null = null;
  let faceSmall: string | null = null;
  if (o.sprites !== undefined) {
    const s = requireObject(ctx, 'sprites', o.sprites);
    if (s && s.face !== undefined && s.face !== null) face = requireString(ctx, 'sprites.face', s.face);
    if (s && s.faceSmall !== undefined && s.faceSmall !== null) {
      faceSmall = requireString(ctx, 'sprites.faceSmall', s.faceSmall);
      if (face === null) fail(ctx, 'sprites.faceSmall', 'face が ないと かけない');
    }
  }
  return finish(ctx, {
    id: requireString(ctx, 'id', o.id) ?? '',
    name: requireString(ctx, 'name', o.name) ?? '',
    color: requireString(ctx, 'color', o.color) ?? '#000000',
    sprites: { face, faceSmall },
    ...readBlip(ctx, o.blip),
  });
}
