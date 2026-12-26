import { fail, finish, makeCtx, requireArray, requireNumber, requireObject, requireString } from './validate';
import type { Ctx, Validated } from './validate';
import { ICON_NAMES } from './icon-names';
import type { IconName } from './icon-names';

/** 記号の文字の `{名前}` を見つける正規表現の元。検証（validateSkillsFile）と差し込み（skillChips）で同じ規則を使う */
export const CHIP_PLACEHOLDER = '\\{([^{}]+)\\}';
/** 記号の絵。アイコンの名前か、クラスの絵（`role:bow` → role-bow.png） */
export type ChipIcon = IconName | `role:${string}`;
/** 技の説明の記号 1 つ。text は横に添える短い文字（数・秒・マス）。無ければ空 */
export type Chip = { icon: ChipIcon; text: string };
/** chips は技の説明の記号の並び。text の `{名前}` は params の値に置き換わる（skillChips） */
export type SkillDef = { id: string; label: string; chips: Chip[]; params: Record<string, number> };
export type BondDef = { a: string; b: string; bonus: number };

/** id を持つ定義の配列を検証する共通部分。id の重複もここで見る */
function validateIdArray<T extends { id: string }>(
  file: string,
  raw: unknown,
  readOne: (ctx: Ctx, path: string, o: Record<string, unknown>) => T,
): Validated<T[]> {
  const ctx = makeCtx(file);
  const arr = requireArray(ctx, '', raw, { min: 1 });
  if (!arr) return { ok: false, errors: ctx.errors };

  const seen = new Set<string>();
  const out: T[] = [];
  arr.forEach((item, i) => {
    const path = `[${i}]`;
    const o = requireObject(ctx, path, item);
    if (!o) return;
    const def = readOne(ctx, path, o);
    if (def.id !== '') {
      if (seen.has(def.id)) fail(ctx, `${path}.id`, `id が じゅうふくしている: ${def.id}`);
      seen.add(def.id);
    }
    out.push(def);
  });
  return finish(ctx, out);
}

function readParams(ctx: Ctx, path: string, v: unknown): Record<string, number> {
  const o = requireObject(ctx, path, v);
  if (!o) return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(o)) {
    const n = requireNumber(ctx, `${path}.${key}`, value);
    if (n !== null) out[key] = n;
  }
  return out;
}

function isChipIcon(v: string): v is ChipIcon {
  return (ICON_NAMES as readonly string[]).includes(v) || /^role:[a-z]+$/.test(v);
}

function readChips(ctx: Ctx, path: string, v: unknown, params: Record<string, number>): Chip[] {
  const out: Chip[] = [];
  requireArray(ctx, path, v, { min: 1 })?.forEach((item, i) => {
    const p = `${path}[${i}]`;
    const o = requireObject(ctx, p, item);
    if (!o) return;
    const icon = requireString(ctx, `${p}.icon`, o.icon) ?? '';
    const text = o.text === undefined ? '' : requireString(ctx, `${p}.text`, o.text) ?? '';
    for (const m of text.matchAll(new RegExp(CHIP_PLACEHOLDER, 'g'))) {
      if (!Object.hasOwn(params, m[1]!)) fail(ctx, `${p}.text`, `{${m[1]}} が params に ない`);
    }
    if (isChipIcon(icon)) out.push({ icon, text });
    else if (icon !== '') fail(ctx, `${p}.icon`, `アイコンの 名前に ない: ${icon}`);
  });
  return out;
}

export function validateSkillsFile(file: string, raw: unknown): Validated<SkillDef[]> {
  return validateIdArray<SkillDef>(file, raw, (ctx, path, o) => {
    const params = readParams(ctx, `${path}.params`, o.params);
    return {
      id: requireString(ctx, `${path}.id`, o.id) ?? '',
      label: requireString(ctx, `${path}.label`, o.label) ?? '',
      chips: readChips(ctx, `${path}.chips`, o.chips, params),
      params,
    };
  });
}

export function validateBondsFile(file: string, raw: unknown): Validated<BondDef[]> {
  const ctx = makeCtx(file);
  const arr = requireArray(ctx, '', raw, { min: 1 });
  if (!arr) return { ok: false, errors: ctx.errors };

  const out: BondDef[] = [];
  arr.forEach((item, i) => {
    const path = `[${i}]`;
    const o = requireObject(ctx, path, item);
    if (!o) return;
    const a = requireString(ctx, `${path}.a`, o.a) ?? '';
    const b = requireString(ctx, `${path}.b`, o.b) ?? '';
    if (a !== '' && a === b) fail(ctx, `${path}.b`, 'じぶん じしんとの きずなは つくれない');
    out.push({ a, b, bonus: requireNumber(ctx, `${path}.bonus`, o.bonus, { min: 1 }) ?? 1 });
  });
  return finish(ctx, out);
}


export function validateLinesFile(file: string, raw: unknown): Validated<Record<string, string>> {
  const ctx = makeCtx(file);
  const o = requireObject(ctx, '', raw);
  if (!o) return { ok: false, errors: ctx.errors };
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(o)) {
    const text = requireString(ctx, key, value);
    if (text !== null) out[key] = text;
  }
  return finish(ctx, out);
}

/**
 * 成長の調整値。レベルアップの頻度（xpPerLevel）を決める。1 レベルの強化量は
 * 仲間・敵ごとの growth（UnitDef）が持つ。
 * hitXp / healXp / clearXp を整数に縛るのは、経験値が小数になるとリザルト画面に
 * 4.5/12 のような値が出るため
 */
export type GrowthDef = {
  maxLevel: number;
  /** レベル n から n+1 に必要な経験値は n × xpPerLevel */
  xpPerLevel: number;
  /** 敵を倒したときの経験値に、敵のレベルが 1 上がるごとに足す量（xpForDefeat） */
  enemyLevelXp: number;
  /** 命中1回ごとに攻撃側へ入る経験値 */
  hitXp: number;
  /** 攻撃を受けるごとに受けた側（味方）へ入る経験値。盾役が受けて育つため */
  damagedXp: number;
  /** 回復1回ごとに回復側へ入る経験値 */
  healXp: number;
  /** 撃破時、とどめ以外でダメージを与えた味方へ配る割合 */
  assistRatio: number;
  /** ステージクリア時、退場していない味方全員へ入る経験値 */
  clearXp: number;
  /** 敵味方の最大 HP（初めの値と伸び）に掛ける倍率。1 以上、小数可。村のごほうびには掛けない */
  hpScale: number;
};

export function validateGrowthFile(file: string, raw: unknown): Validated<GrowthDef> {
  const ctx = makeCtx(file);
  const o = requireObject(ctx, '', raw);
  if (!o) return { ok: false, errors: ctx.errors };
  const growth: GrowthDef = {
    maxLevel: requireNumber(ctx, 'maxLevel', o.maxLevel, { min: 1, int: true }) ?? 1,
    xpPerLevel: requireNumber(ctx, 'xpPerLevel', o.xpPerLevel, { min: 1, int: true }) ?? 1,
    enemyLevelXp: requireNumber(ctx, 'enemyLevelXp', o.enemyLevelXp, { min: 0, int: true }) ?? 0,
    hitXp: requireNumber(ctx, 'hitXp', o.hitXp, { min: 0, int: true }) ?? 0,
    damagedXp: requireNumber(ctx, 'damagedXp', o.damagedXp, { min: 0, int: true }) ?? 0,
    healXp: requireNumber(ctx, 'healXp', o.healXp, { min: 0, int: true }) ?? 0,
    assistRatio: requireNumber(ctx, 'assistRatio', o.assistRatio, { min: 0, max: 1 }) ?? 0,
    clearXp: requireNumber(ctx, 'clearXp', o.clearXp, { min: 0, int: true }) ?? 0,
    hpScale: requireNumber(ctx, 'hpScale', o.hpScale, { min: 1 }) ?? 1,
  };
  return finish(ctx, growth);
}
