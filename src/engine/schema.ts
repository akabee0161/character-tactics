export type StatKey = 'maxHp' | 'power' | 'guard' | 'speed' | 'resist';
import { footCorners } from './footprint';

export type Vec2 = { x: number; y: number };
export type AttackKind = 'melee' | 'bow' | 'magic' | 'heal';

export const ATTACK_KINDS: readonly AttackKind[] = ['melee', 'bow', 'magic', 'heal'];

export type ValidationError = { file: string; path: string; reason: string };
export type Validated<T> = { ok: true; value: T } | { ok: false; errors: ValidationError[] };

/** 1ファイルぶんの検証中に集めたエラー。1つ目で打ち切らず全部集める */
export type Ctx = { file: string; errors: ValidationError[] };

export function makeCtx(file: string): Ctx {
  return { file, errors: [] };
}

function fail(ctx: Ctx, path: string, reason: string): null {
  ctx.errors.push({ file: ctx.file, path, reason });
  return null;
}

/**
 * どのヘルパも、値が不正なら ctx.errors に積んで null を返す。
 * 「正しく null だった」場合と区別はつかないが、errors が空でないかぎり
 * 結果そのものが捨てられるので、呼び出し側で区別する必要はない。
 */
export function requireObject(ctx: Ctx, path: string, v: unknown): Record<string, unknown> | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) {
    return fail(ctx, path, 'オブジェクトが ひつよう');
  }
  return v as Record<string, unknown>;
}

export function requireString(ctx: Ctx, path: string, v: unknown): string | null {
  if (typeof v !== 'string' || v === '') return fail(ctx, path, 'からでない もじれつが ひつよう');
  return v;
}

export function requireNumber(
  ctx: Ctx,
  path: string,
  v: unknown,
  opts: { min?: number; max?: number; int?: boolean } = {},
): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fail(ctx, path, 'かずが ひつよう');
  if (opts.int === true && !Number.isInteger(v)) return fail(ctx, path, 'せいすうが ひつよう');
  if (opts.min !== undefined && v < opts.min) return fail(ctx, path, `${opts.min} いじょうが ひつよう`);
  if (opts.max !== undefined && v > opts.max) return fail(ctx, path, `${opts.max} いかが ひつよう`);
  return v;
}

export function requireNumberOrNull(
  ctx: Ctx,
  path: string,
  v: unknown,
  opts: { min?: number; max?: number } = {},
): number | null {
  if (v === null) return null;
  if (v === undefined) return fail(ctx, path, 'かず または null が ひつよう');
  return requireNumber(ctx, path, v, opts);
}

export function requireBoolean(ctx: Ctx, path: string, v: unknown): boolean | null {
  if (typeof v !== 'boolean') return fail(ctx, path, 'true か false が ひつよう');
  return v;
}

export function requireEnum<T extends string>(
  ctx: Ctx,
  path: string,
  v: unknown,
  allowed: readonly T[],
): T | null {
  if (typeof v !== 'string' || !allowed.includes(v as T)) {
    return fail(ctx, path, `つぎの どれかが ひつよう: ${allowed.join(' / ')}`);
  }
  return v as T;
}

export function requireArray(
  ctx: Ctx,
  path: string,
  v: unknown,
  opts: { min?: number } = {},
): unknown[] | null {
  if (!Array.isArray(v)) return fail(ctx, path, 'はいれつが ひつよう');
  if (opts.min !== undefined && v.length < opts.min) {
    return fail(ctx, path, `ようそが ${opts.min} こ いじょう ひつよう`);
  }
  return v;
}

export function requireVec2(ctx: Ctx, path: string, v: unknown): Vec2 | null {
  const o = requireObject(ctx, path, v);
  if (!o) return null;
  const x = requireNumber(ctx, `${path}.x`, o.x);
  const y = requireNumber(ctx, `${path}.y`, o.y);
  if (x === null || y === null) return null;
  return { x, y };
}

/** ctx にエラーが1つでもあれば失敗として返す。なければ value を包んで返す */
function finish<T>(ctx: Ctx, value: T): Validated<T> {
  return ctx.errors.length > 0 ? { ok: false, errors: ctx.errors } : { ok: true, value };
}

/** フィールド用スプライトシートの1状態ぶん */
export type MapAnim = { frames: number; fps: number };

/**
 * フィールド用スプライトシート。行 = 状態index × 4 + 方向index の 12 行。
 * 状態は idle, walk, attack の順、方向は down, up, left, right の順
 */
export type MapSheet = {
  /** assets/images 内のファイル名 */
  sheet: string;
  /** 1フレームの一辺。正方形 */
  frame: number;
  idle: MapAnim;
  walk: MapAnim;
  attack: MapAnim;
};

/** ユニットの絵。role・face・faceSmall は静止画のまま。map だけがシート。faceSmall は小さい枠（40px 以下）用の顔で、無ければ face を使う */
export type Sprites = { role: string | null; face: string | null; faceSmall: string | null; map: MapSheet | null };

const NO_SPRITES: Sprites = { role: null, face: null, faceSmall: null, map: null };

function readMapAnim(ctx: Ctx, path: string, v: unknown): MapAnim | null {
  const o = requireObject(ctx, path, v);
  if (!o) return null;
  const frames = requireNumber(ctx, `${path}.frames`, o.frames, { min: 1, int: true });
  // 1fps 未満は 1コマが 1秒より長い。実用しないので下限を 1 にする
  const fps = requireNumber(ctx, `${path}.fps`, o.fps, { min: 1 });
  if (frames === null || fps === null) return null;
  return { frames, fps };
}

function readMapSheet(ctx: Ctx, v: unknown): MapSheet | null {
  if (v === undefined || v === null) return null;
  const o = requireObject(ctx, 'sprites.map', v);
  if (!o) return null;
  const sheet = requireString(ctx, 'sprites.map.sheet', o.sheet);
  const frame = requireNumber(ctx, 'sprites.map.frame', o.frame, { min: 1, int: true });
  const idle = readMapAnim(ctx, 'sprites.map.idle', o.idle);
  const walk = readMapAnim(ctx, 'sprites.map.walk', o.walk);
  const attack = readMapAnim(ctx, 'sprites.map.attack', o.attack);
  if (sheet === null || frame === null || idle === null || walk === null || attack === null) return null;
  return { sheet, frame, idle, walk, attack };
}

function readSprites(ctx: Ctx, v: unknown): Sprites {
  if (v === undefined) return { ...NO_SPRITES };
  const o = requireObject(ctx, 'sprites', v);
  if (!o) return { ...NO_SPRITES };
  const name = (key: 'role' | 'face' | 'faceSmall'): string | null => {
    const raw = o[key];
    if (raw === undefined || raw === null) return null;
    return requireString(ctx, `sprites.${key}`, raw);
  };
  const face = name('face');
  const faceSmall = name('faceSmall');
  // 小さい枠だけに顔が出るのはおかしいので、face 無しの faceSmall は書けない
  if (faceSmall !== null && face === null) fail(ctx, 'sprites.faceSmall', 'face が ないと かけない');
  return { role: name('role'), face, faceSmall, map: readMapSheet(ctx, o.map) };
}

/**
 * 1 レベルあたりの伸び（0 以上の数。小数可）。能力 = 初めの値 + floor(伸び × (レベル − 1)) + 村のごほうび。
 * 速さ（speed）は移動の速さ（px/秒）なので、伸びは基本 0
 */
export type StatGrowth = { maxHp: number; power: number; guard: number; resist: number; speed: number };

export const STAT_GROWTH_KEYS = ['maxHp', 'power', 'guard', 'resist', 'speed'] as const;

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
  sprites: Sprites;
};

export type EnemyDef = UnitDef & {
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

function readXpRate(ctx: Ctx, v: unknown): number {
  const n = requireNumber(ctx, 'xpRate', v, { max: 1 }) ?? 1;
  if (n <= 0) fail(ctx, 'xpRate', '0 より大きい かずが ひつよう');
  return n;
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
  };
}

export function validateUnitDef(file: string, raw: unknown): Validated<UnitDef> {
  const ctx = makeCtx(file);
  const o = requireObject(ctx, '', raw);
  if (!o) return { ok: false, errors: ctx.errors };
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
  });
}

/** summary の `{名前}` を見つける正規表現の元。検証（validateSkillsFile）と差し込み（skillSummary）で同じ規則を使う */
export const SUMMARY_PLACEHOLDER = '\\{([^{}]+)\\}';
/** summary は一言の説明。`{名前}` は params の値に置き換わる（skillSummary） */
export type SkillDef = { id: string; label: string; summary: string; params: Record<string, number> };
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

export function validateSkillsFile(file: string, raw: unknown): Validated<SkillDef[]> {
  return validateIdArray<SkillDef>(file, raw, (ctx, path, o) => {
    const params = readParams(ctx, `${path}.params`, o.params);
    const summary = requireString(ctx, `${path}.summary`, o.summary) ?? '';
    for (const m of summary.matchAll(new RegExp(SUMMARY_PLACEHOLDER, 'g'))) {
      if (!Object.hasOwn(params, m[1]!)) fail(ctx, `${path}.summary`, `{${m[1]}} が params に ない`);
    }
    return {
      id: requireString(ctx, `${path}.id`, o.id) ?? '',
      label: requireString(ctx, `${path}.label`, o.label) ?? '',
      summary,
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

export type AiDef =
  | { kind: 'sentry'; sightRange: number }
  | { kind: 'aggressive' }
  | { kind: 'guard'; post: Vec2; leash: number; sightRange: number };

export const AI_KINDS: readonly AiDef['kind'][] = ['sentry', 'aggressive', 'guard'];

/** ステージの1マスの大きさ。これ以外の cell は受け付けない（README「アセットの大きさの規約」） */
export const CELL_PX = 32;

/** 着く。目標地点を小さくし、その前に強い敵を置けば、実質的に「ボスを倒したら勝ち」になる */
export type ReachCond = {
  type: 'reach';
  pos: Vec2;
  radius: number;
  /** 'any' なら味方のだれでもよい。それ以外は到達すべき UnitDef id */
  by: 'any' | string;
};

/**
 * 勝ちの条件。
 * - reach: 目標地点に着けば勝ち
 * - survive: 戦闘の時間が seconds に達した時点で、負けの条件に当たっていなければ勝ち
 * - annihilate: 生きている敵が 0 体で、出ていない波も無ければ勝ち
 */
export type VictoryCond =
  | ReachCond
  | { type: 'survive'; seconds: number }
  | { type: 'annihilate' };

export type DefeatCond =
  | { type: 'unitLost'; defIds: string[] }
  | { type: 'allPlayerUnitsLost' };

export type EnemyPlacement = { defId: string; pos: Vec2; ai: AiDef };

/** 波で出る敵 1 体。出る場所は決まった座標（ランダムにしない） */
export type WaveEnemy = { defId: string; pos: Vec2 };

/** 波。at の秒に enemies が同時に出る。出た敵は aggressive 固定でプレイヤーを追う */
export type WaveDef = {
  /** 戦闘開始からの秒 */
  at: number;
  enemies: WaveEnemy[];
};

export type IntroLine = {
  /** null なら地の文。ネームプレートと顔の丸を出さない */
  speaker: string | null;
  /** text と lineId は排他。検証で片方だけが埋まることを保証する */
  text: string | null;
  lineId: string | null;
};

/** 仲間が加わるときの定義。talk は加わる会話（intro と同じ行） */
export type RecruitDef = { unitId: string; level: number; talk: IntroLine[] };

/** 説得の相手。普通の敵として置かれ、persuader が 2 マス以内に入ると会話が始まる */
export type PersuasionDef = RecruitDef & { foeId: string; pos: Vec2; ai: AiDef; persuader: string };

export const STAT_KEYS: readonly StatKey[] = ['maxHp', 'power', 'guard', 'speed', 'resist'];

export const VILLAGE_EFFECT_TYPES = ['talk', 'heal', 'powerUp', 'xp', 'stat', 'recruit'] as const;

export type VillageEffect =
  | { type: 'talk' }
  | { type: 'heal' }
  | { type: 'powerUp'; amount: number }
  | { type: 'xp'; amount: number }
  | { type: 'stat'; stat: StatKey; amount: number }
  | { type: 'recruit'; recruit: RecruitDef };

/** 村の talk の話し手にだけ書ける。村を訪れた仲間に話させる（本文の {visitor} は訪れた仲間の名前） */
export const VISITOR_SPEAKER = '$visitor';

/**
 * recruit の村は text が null（会話が text の代わり）。それ以外は必ず text がある。
 * npc は話す村人の ID、talk は村人と訪れた仲間のやりとり（intro と同じ行。どちらも省略できる）
 */
export type VillageDef = {
  id: string; col: number; row: number; text: string | null; npc: string | null; talk: IntroLine[];
  effect: VillageEffect;
};

/**
 * legend の speed の下限。これより遅いマスは事実上通れないので walkable: false を使う。
 * フローフィールドの距離（Int32Array）もあふれない: 1歩のコストは最大 DIAG_COST / 0.1 = 140 で、
 * 16x23 のマップで最も長い最短の道（367歩）でも 51,380
 */
export const MIN_TILE_SPEED = 0.1;

/** legend の light（明かりの輪の半径 px）の範囲。darkness のあるステージだけで使える */
export const MIN_LIGHT_RADIUS = 8;
export const MAX_LIGHT_RADIUS = 160;
/** ステージの darkness（暗い膜の濃さ）の上限。0 は「暗さなし」なので書かせない */
export const MAX_DARKNESS = 0.9;

/**
 * mapRows の1文字が何を表すか。tile は assets/images 内のファイル名。null なら単色で描く。
 * speed はそのマスでの移動の速さの倍率（MIN_TILE_SPEED 以上 1 以下）。省略時は 1 で、書かれたときだけ入る
 * light はそのマスにある明かり（燭台・たき火など）の輪の半径 px。歩けないマスにも書ける。darkness のあるステージだけ
 */
export type LegendEntry = { tile: string | null; walkable: boolean; speed?: number; light?: number };
export type Legend = Record<string, LegendEntry>;

/** legend を書かないステージの既定。'.' 歩ける / '#' 歩けない、どちらも単色 */
export const DEFAULT_LEGEND: Legend = Object.freeze({
  '.': Object.freeze({ tile: null, walkable: true }),
  '#': Object.freeze({ tile: null, walkable: false }),
}) as Legend;

export type PlacementDef = {
  /** この y 以上（画面で下）なら配置できる */
  minY: number;
  /** ステージ開始時の味方の初期位置。roster より少なければ先頭から繰り返す */
  starts: Vec2[];
};

/** クリアの時間（秒）の目安。この秒以下で金・銀・銅。金 < 銀 < 銅 */
export type ParTimes = { gold: number; silver: number; bronze: number };

export type StageDef = {
  /** ファイル名と一致させる。セーブのキーになる */
  id: string;
  /** ステージの並び順。昇順に並べる。欠番は許すが重複は不可 */
  order: number;
  name: string;
  cell: number;
  /** 1文字 = 1マス。文字の意味は legend（省略時は DEFAULT_LEGEND） */
  mapRows: string[];
  /** mapRows の文字の意味。省略時は DEFAULT_LEGEND */
  legend?: Legend;
  /** 暗い膜の濃さ（0 より大きく MAX_DARKNESS 以下）。書かないステージは暗くしない */
  darkness?: number;
  placement: PlacementDef;
  roster: string[];
  /** このステージの敵（配置・時間湧き・説得の相手）のレベル。1 以上の整数。必須 */
  enemyLevel: number;
  /** そのステージに挑むときの、出撃する仲間の平均レベルの目安（バランステストが、ここから測る）。1 以上の整数。必須 */
  expectedLevel: number;
  /** クリアの時間（秒）の金・銀・銅の目安。整数で 金 < 銀 < 銅。必須。直すと前の記録の評価も変わる */
  parTimes: ParTimes;
  enemies: EnemyPlacement[];
  /** 時間で出る敵の波。at の昇順（読み込みで保証する）。省略時は [] */
  waves: WaveDef[];
  victory: VictoryCond;
  defeat: DefeatCond[];
  intro?: IntroLine[];
  outro?: IntroLine[];
  /** 開始時にすでに加わっている仲間 */
  joins: RecruitDef[];
  persuasions: PersuasionDef[];
  villages: VillageDef[];
};

function readMapRows(ctx: Ctx, v: unknown, legend: Legend): string[] {
  const arr = requireArray(ctx, 'mapRows', v, { min: 1 });
  if (!arr) return [];
  const rows: string[] = [];
  let width = -1;
  arr.forEach((item, y) => {
    const row = requireString(ctx, `mapRows[${y}]`, item);
    if (row === null) return;
    if (width < 0) width = row.length;
    else if (row.length !== width) {
      fail(ctx, `mapRows[${y}]`, `ながさが ${width} で ないと いけない（じっさいは ${row.length}）`);
      return;
    }
    if (![...row].every((ch) => legend[ch] !== undefined)) {
      const keys = Object.keys(legend).map((k) => `'${k}'`).join(' と ');
      fail(ctx, `mapRows[${y}]`, `つかえる もじは ${keys} だけ`);
      return;
    }
    rows.push(row);
  });
  return rows;
}

function readLegend(ctx: Ctx, v: unknown): Legend | undefined {
  if (v === undefined) return undefined;
  const o = requireObject(ctx, 'legend', v);
  if (!o) return undefined;
  const out: Legend = {};
  for (const [key, raw] of Object.entries(o)) {
    const path = `legend.${key}`;
    // makeGrid と drawTerrain は row[x]（UTF-16 の1単位）で引くので、えもじなど2単位の文字は使えない
    if (key.length !== 1) {
      fail(ctx, path, 'キーは 1もじで ないと いけない');
      continue;
    }
    const e = requireObject(ctx, path, raw);
    if (!e) continue;
    const tile = e.tile === null ? null : requireString(ctx, `${path}.tile`, e.tile);
    const walkable = requireBoolean(ctx, `${path}.walkable`, e.walkable);
    if (walkable === null) continue;
    const entry: LegendEntry = { tile, walkable };
    if (e.speed !== undefined) {
      if (!walkable) {
        fail(ctx, `${path}.speed`, 'とおれない マスには かけない');
        continue;
      }
      const speed = requireNumber(ctx, `${path}.speed`, e.speed, { min: MIN_TILE_SPEED, max: 1 });
      if (speed === null) continue;
      entry.speed = speed;
    }
    if (e.light !== undefined) {
      const light = requireNumber(ctx, `${path}.light`, e.light, {
        min: MIN_LIGHT_RADIUS, max: MAX_LIGHT_RADIUS, int: true,
      });
      if (light === null) continue;
      entry.light = light;
    }
    out[key] = entry;
  }
  if (Object.keys(out).length === 0) fail(ctx, 'legend', '1つ いじょう ひつよう');
  return out;
}

function readAiDef(ctx: Ctx, path: string, v: unknown): AiDef {
  const o = requireObject(ctx, path, v);
  if (!o) return { kind: 'aggressive' };
  const kind = requireEnum(ctx, `${path}.kind`, o.kind, AI_KINDS);
  switch (kind) {
    case 'sentry':
      return {
        kind: 'sentry',
        sightRange: requireNumber(ctx, `${path}.sightRange`, o.sightRange, { min: 1 }) ?? 1,
      };
    case 'guard':
      return {
        kind: 'guard',
        post: requireVec2(ctx, `${path}.post`, o.post) ?? { x: 0, y: 0 },
        leash: requireNumber(ctx, `${path}.leash`, o.leash, { min: 1 }) ?? 1,
        sightRange: requireNumber(ctx, `${path}.sightRange`, o.sightRange, { min: 1 }) ?? 1,
      };
    default:
      // kind が null（未知の値）だったときもここに来る。エラーはすでに積まれている
      return { kind: 'aggressive' };
  }
}

function readVictory(ctx: Ctx, v: unknown): VictoryCond {
  const fallback: ReachCond = { type: 'reach', pos: { x: 0, y: 0 }, radius: 1, by: 'any' };
  const o = requireObject(ctx, 'victory', v);
  if (!o) return fallback;
  const type = requireEnum(ctx, 'victory.type', o.type, ['reach', 'survive', 'annihilate'] as const);
  if (type === null) return fallback;
  if (type === 'annihilate') return { type: 'annihilate' };
  if (type === 'survive') {
    return { type: 'survive', seconds: requireNumber(ctx, 'victory.seconds', o.seconds, { min: 1 }) ?? 1 };
  }
  return {
    type: 'reach',
    pos: requireVec2(ctx, 'victory.pos', o.pos) ?? { x: 0, y: 0 },
    radius: requireNumber(ctx, 'victory.radius', o.radius, { min: 1 }) ?? 1,
    by: requireString(ctx, 'victory.by', o.by) ?? 'any',
  };
}

function readDefeat(ctx: Ctx, v: unknown): DefeatCond[] {
  const arr = requireArray(ctx, 'defeat', v, { min: 1 });
  if (!arr) return [];
  const out: DefeatCond[] = [];
  arr.forEach((item, i) => {
    const path = `defeat[${i}]`;
    const o = requireObject(ctx, path, item);
    if (!o) return;
    const type = requireEnum(ctx, `${path}.type`, o.type, ['unitLost', 'allPlayerUnitsLost'] as const);
    if (type === 'unitLost') {
      const ids = requireArray(ctx, `${path}.defIds`, o.defIds, { min: 1 }) ?? [];
      const defIds: string[] = [];
      ids.forEach((id, j) => {
        const s = requireString(ctx, `${path}.defIds[${j}]`, id);
        if (s !== null) defIds.push(s);
      });
      out.push({ type: 'unitLost', defIds });
    } else if (type === 'allPlayerUnitsLost') {
      out.push({ type: 'allPlayerUnitsLost' });
    }
  });
  return out;
}

function readStringArray(ctx: Ctx, path: string, v: unknown, min: number): string[] {
  const arr = requireArray(ctx, path, v, { min });
  if (!arr) return [];
  const out: string[] = [];
  arr.forEach((item, i) => {
    const s = requireString(ctx, `${path}[${i}]`, item);
    if (s !== null) out.push(s);
  });
  return out;
}

function isWalkableCell(cell: number, mapRows: string[], legend: Legend, pos: Vec2): boolean {
  const cx = Math.floor(pos.x / cell);
  const cy = Math.floor(pos.y / cell);
  const row = mapRows[cy];
  if (row === undefined || cx < 0 || cx >= row.length) return false;
  return legend[row[cx]!]?.walkable === true;
}

function readPlacement(
  ctx: Ctx,
  v: unknown,
  mapRows: string[],
  cell: number,
  checkWalkable: (path: string, pos: Vec2) => void,
): PlacementDef & { minYValid: boolean } {
  const o = requireObject(ctx, 'placement', v);
  if (!o) return { minY: 0, starts: [], minYValid: false };

  const maxY = mapRows.length * cell;
  const minYRaw = requireNumber(
    ctx, 'placement.minY', o.minY, maxY > 0 ? { min: 0, max: maxY - 1 } : { min: 0 },
  );
  const minY = minYRaw ?? 0;
  const minYValid = minYRaw !== null;

  const raw = requireArray(ctx, 'placement.starts', o.starts, { min: 1 }) ?? [];
  const starts: Vec2[] = [];
  raw.forEach((item, i) => {
    const path = `placement.starts[${i}]`;
    const pos = requireVec2(ctx, path, item);
    if (pos === null) return;
    checkWalkable(path, pos);
    if (pos.y < minY) fail(ctx, path, `minY（${minY}）いじょうで ないと いけない`);
    starts.push(pos);
  });

  return { minY, starts, minYValid };
}

/**
 * 波。出る場所は、配置の線（placement.minY）より下でもよい（左右・下からも来る）。
 * at は昇順で、同じ秒は 1 つの波にまとめる（警告を波ごとに 1 回出すため）
 */
function readWaves(
  ctx: Ctx,
  v: unknown,
  checkWalkable: (path: string, pos: Vec2) => void,
): WaveDef[] {
  if (v === undefined) return [];
  const arr = requireArray(ctx, 'waves', v) ?? [];
  const out: WaveDef[] = [];
  arr.forEach((item, i) => {
    const path = `waves[${i}]`;
    const o = requireObject(ctx, path, item);
    if (!o) return;
    const at = requireNumber(ctx, `${path}.at`, o.at, { min: 0 }) ?? 0;
    const prev = out[out.length - 1];
    if (prev !== undefined && at <= prev.at) {
      fail(ctx, `${path}.at`, `前の波（${prev.at}）より おおきい 秒が ひつよう`);
    }
    const enemiesRaw = requireArray(ctx, `${path}.enemies`, o.enemies, { min: 1 }) ?? [];
    const enemies = enemiesRaw.flatMap((raw, j): WaveEnemy[] => {
      const ePath = `${path}.enemies[${j}]`;
      const e = requireObject(ctx, ePath, raw);
      if (!e) return [];
      const pos = requireVec2(ctx, `${ePath}.pos`, e.pos) ?? { x: 0, y: 0 };
      checkWalkable(`${ePath}.pos`, pos);
      return [{ defId: requireString(ctx, `${ePath}.defId`, e.defId) ?? '', pos }];
    });
    out.push({ at, enemies });
  });
  return out;
}

/**
 * text と lineId は排他にする。片方を優先する暗黙のルールを作ると、
 * 直したつもりが効いていない事故が起きるため、両方書いたらエラーにする。
 */
function readIntroLine(ctx: Ctx, path: string, v: unknown, allowVisitor = false): IntroLine {
  const o = requireObject(ctx, path, v);
  if (!o) return { speaker: null, text: null, lineId: null };

  const hasText = o.text !== undefined;
  const hasLineId = o.lineId !== undefined;
  if (hasText && hasLineId) fail(ctx, path, 'text と lineId は どちらか いっぽうだけ');
  else if (!hasText && !hasLineId) fail(ctx, path, 'text か lineId の どちらかが ひつよう');

  // speaker は「省略」と「明示的な null」を同じ意味（地の文）として扱う
  const speaker = o.speaker == null ? null : requireString(ctx, `${path}.speaker`, o.speaker);
  if (speaker === VISITOR_SPEAKER && !allowVisitor) {
    fail(ctx, `${path}.speaker`, `${VISITOR_SPEAKER} は 村の talk にだけ かける`);
  }
  return {
    speaker,
    text: hasText ? requireString(ctx, `${path}.text`, o.text) : null,
    lineId: hasLineId ? requireString(ctx, `${path}.lineId`, o.lineId) : null,
  };
}

function readTalk(ctx: Ctx, path: string, v: unknown, allowVisitor = false): IntroLine[] {
  const arr = requireArray(ctx, path, v, { min: 1 }) ?? [];
  return arr.map((item, i) => readIntroLine(ctx, `${path}[${i}]`, item, allowVisitor));
}

function readRecruit(ctx: Ctx, path: string, o: Record<string, unknown>): RecruitDef {
  return {
    unitId: requireString(ctx, `${path}.unitId`, o.unitId) ?? '',
    level: requireNumber(ctx, `${path}.level`, o.level, { min: 1, int: true }) ?? 1,
    talk: readTalk(ctx, `${path}.talk`, o.talk),
  };
}

function readJoins(ctx: Ctx, v: unknown): RecruitDef[] {
  if (v === undefined) return [];
  const arr = requireArray(ctx, 'joins', v) ?? [];
  const out: RecruitDef[] = [];
  arr.forEach((item, i) => {
    const o = requireObject(ctx, `joins[${i}]`, item);
    if (o) out.push(readRecruit(ctx, `joins[${i}]`, o));
  });
  return out;
}

function readPersuasions(
  ctx: Ctx,
  v: unknown,
  checkWalkable: (path: string, pos: Vec2) => void,
  checkAboveLine: (path: string, pos: Vec2) => void,
): PersuasionDef[] {
  if (v === undefined) return [];
  const arr = requireArray(ctx, 'persuasions', v) ?? [];
  const out: PersuasionDef[] = [];
  arr.forEach((item, i) => {
    const path = `persuasions[${i}]`;
    const o = requireObject(ctx, path, item);
    if (!o) return;
    const pos = requireVec2(ctx, `${path}.pos`, o.pos) ?? { x: 0, y: 0 };
    checkWalkable(`${path}.pos`, pos);
    checkAboveLine(`${path}.pos`, pos);
    const ai = readAiDef(ctx, `${path}.ai`, o.ai);
    if (ai.kind === 'guard') checkWalkable(`${path}.ai.post`, ai.post);
    out.push({
      ...readRecruit(ctx, path, o),
      foeId: requireString(ctx, `${path}.foeId`, o.foeId) ?? '',
      pos,
      ai,
      persuader: requireString(ctx, `${path}.persuader`, o.persuader) ?? '',
    });
  });
  return out;
}

function readVillageEffect(ctx: Ctx, path: string, v: unknown): VillageEffect {
  const o = requireObject(ctx, path, v);
  if (!o) return { type: 'talk' };
  const type = requireEnum(ctx, `${path}.type`, o.type, VILLAGE_EFFECT_TYPES);
  const amount = (): number =>
    requireNumber(ctx, `${path}.amount`, o.amount, { min: 1, int: true }) ?? 1;
  switch (type) {
    case 'heal':
      return { type: 'heal' };
    case 'powerUp':
      return { type: 'powerUp', amount: amount() };
    case 'xp':
      return { type: 'xp', amount: amount() };
    case 'stat':
      return {
        type: 'stat',
        stat: requireEnum(ctx, `${path}.stat`, o.stat, STAT_KEYS) ?? 'maxHp',
        amount: amount(),
      };
    case 'recruit':
      return { type: 'recruit', recruit: readRecruit(ctx, path, o) };
    default:
      // 'talk' と、未知の type（エラーは積まれている）
      return { type: 'talk' };
  }
}

function readVillages(
  ctx: Ctx,
  v: unknown,
  isBlockedCell: (col: number, row: number) => boolean | null,
): VillageDef[] {
  if (v === undefined) return [];
  const arr = requireArray(ctx, 'villages', v) ?? [];
  const out: VillageDef[] = [];
  const ids = new Set<string>();
  const cells = new Set<string>();
  arr.forEach((item, i) => {
    const path = `villages[${i}]`;
    const o = requireObject(ctx, path, item);
    if (!o) return;
    const id = requireString(ctx, `${path}.id`, o.id) ?? '';
    if (id !== '') {
      if (ids.has(id)) fail(ctx, `${path}.id`, `id が じゅうふくしている: ${id}`);
      ids.add(id);
    }
    const colRaw = requireNumber(ctx, `${path}.col`, o.col, { min: 0, int: true });
    const rowRaw = requireNumber(ctx, `${path}.row`, o.row, { min: 0, int: true });
    const col = colRaw ?? 0;
    const row = rowRaw ?? 0;
    // col / row が不正なときは、すでにその報告が出ているので、マスについての報告を重ねない
    if (colRaw !== null && rowRaw !== null) {
      const blocked = isBlockedCell(col, row);
      if (blocked === null) fail(ctx, path, 'マップの そとに おけない');
      else if (!blocked) fail(ctx, path, '村は とおれない マスに おく');
      const key = `${col},${row}`;
      if (cells.has(key)) fail(ctx, path, `おなじ マスに 村が ふたつ ある: ${key}`);
      cells.add(key);
    }
    const effect = readVillageEffect(ctx, `${path}.effect`, o.effect);
    let text: string | null = null;
    if (effect.type === 'recruit') {
      if (o.text !== undefined) fail(ctx, `${path}.text`, 'recruit の村には text を かかない（talk を つかう）');
    } else {
      text = requireString(ctx, `${path}.text`, o.text);
    }
    const npc = o.npc === undefined || o.npc === null ? null : requireString(ctx, `${path}.npc`, o.npc);
    const talk = o.talk === undefined ? [] : readTalk(ctx, `${path}.talk`, o.talk, true);
    out.push({ id, col, row, text, npc, talk, effect });
  });
  return out;
}

function readParTimes(ctx: Ctx, v: unknown): ParTimes {
  const o = requireObject(ctx, 'parTimes', v);
  const read = (key: keyof ParTimes): number | null => (o ? requireNumber(ctx, `parTimes.${key}`, o[key], { min: 1, int: true }) : null);
  const gold = read('gold');
  const silver = read('silver');
  const bronze = read('bronze');
  if (gold !== null && silver !== null && bronze !== null && !(gold < silver && silver < bronze)) {
    fail(ctx, 'parTimes', 'gold < silver < bronze の じゅんに おおきく する');
  }
  return { gold: gold ?? 1, silver: silver ?? 2, bronze: bronze ?? 3 };
}

export function validateStageDef(file: string, raw: unknown): Validated<StageDef> {
  const ctx = makeCtx(file);
  const o = requireObject(ctx, '', raw);
  if (!o) return { ok: false, errors: ctx.errors };

  // walkable 検証に使うので、cell / legend / mapRows を先に読む
  // マスは 32px だけ。足元の箱（幅12px）の四隅だけで調べる判定（footCorners）は、箱より大きいマスでないと
  // 箱の真ん中にかかる壁を見逃す。タイルの大きさ（TILE_SIDES）も 32px のマスを割り切る前提
  const cellRaw = requireNumber(ctx, 'cell', o.cell, { int: true });
  if (cellRaw !== null && cellRaw !== CELL_PX) fail(ctx, 'cell', `${CELL_PX} だけ つかえる`);
  const cell = CELL_PX;
  const legend = readLegend(ctx, o.legend);
  const effectiveLegend = legend ?? DEFAULT_LEGEND;
  const mapRows = readMapRows(ctx, o.mapRows, effectiveLegend);
  const checkWalkable = (path: string, pos: Vec2): void => {
    if (mapRows.length === 0) return;
    // ユニットは足元の箱（engine/footprint.ts）で立つので、四隅がすべて通れるマスにあること
    if (!footCorners(pos).every((c) => isWalkableCell(cell, mapRows, effectiveLegend, c))) {
      fail(ctx, path, '足元が 通れない マスに かかる');
    }
  };

  // 村のマス。マップの外なら null、通れないマスなら true、通れるマスなら false
  const isBlockedCell = (col: number, row: number): boolean | null => {
    const line = mapRows[row];
    if (line === undefined || col >= line.length) return null;
    return effectiveLegend[line[col]!]?.walkable === false;
  };

  const placement = readPlacement(ctx, o.placement, mapRows, cell, checkWalkable);
  // placement 自体が読めなかった、または minY が無効（欠落・非数値・範囲外）だったときは
  // minY がフォールバックの 0 になり、すべての敵が「線より下」と誤検出される。
  // その場合はこの検査を止める（placement 自体のエラーは readPlacement 側で報告済み）
  const zoneMinY = placement.minYValid ? placement.minY : null;
  const checkAboveLine = (path: string, pos: Vec2): void => {
    if (zoneMinY !== null && pos.y >= zoneMinY) {
      fail(ctx, path, `placement.minY（${zoneMinY}）より うえに ないと いけない`);
    }
  };

  const enemiesRaw = requireArray(ctx, 'enemies', o.enemies) ?? [];
  const enemies = enemiesRaw.map((item, i) => {
    const path = `enemies[${i}]`;
    const e = requireObject(ctx, path, item);
    const pos = (e && requireVec2(ctx, `${path}.pos`, e.pos)) ?? { x: 0, y: 0 };
    checkWalkable(`${path}.pos`, pos);
    checkAboveLine(`${path}.pos`, pos);
    const ai = readAiDef(ctx, `${path}.ai`, e?.ai);
    if (ai.kind === 'guard') checkWalkable(`${path}.ai.post`, ai.post);
    return {
      defId: (e && requireString(ctx, `${path}.defId`, e.defId)) ?? '',
      pos,
      ai,
    };
  });

  if (o.spawners !== undefined) fail(ctx, 'spawners', 'waves に 書きかえる');

  const stage: StageDef = {
    id: requireString(ctx, 'id', o.id) ?? '',
    order: requireNumber(ctx, 'order', o.order, { min: 1, int: true }) ?? 1,
    name: requireString(ctx, 'name', o.name) ?? '',
    cell,
    mapRows,
    placement: { minY: placement.minY, starts: placement.starts },
    roster: readStringArray(ctx, 'roster', o.roster, 1),
    enemyLevel: requireNumber(ctx, 'enemyLevel', o.enemyLevel, { min: 1, int: true }) ?? 1,
    expectedLevel: requireNumber(ctx, 'expectedLevel', o.expectedLevel, { min: 1, int: true }) ?? 1,
    parTimes: readParTimes(ctx, o.parTimes),
    enemies,
    waves: readWaves(ctx, o.waves, checkWalkable),
    victory: readVictory(ctx, o.victory),
    defeat: readDefeat(ctx, o.defeat),
    joins: readJoins(ctx, o.joins),
    persuasions: readPersuasions(ctx, o.persuasions, checkWalkable, checkAboveLine),
    villages: readVillages(ctx, o.villages, isBlockedCell),
  };

  if (stage.victory.type === 'annihilate' && stage.enemies.length === 0 && stage.waves.length === 0) {
    fail(ctx, 'victory', 'annihilate には 最初の 敵か 波が ひつよう（さいしょから 勝ってしまう）');
  }

  if (legend !== undefined) stage.legend = legend;

  if (o.darkness !== undefined) {
    const darkness = requireNumber(ctx, 'darkness', o.darkness, { max: MAX_DARKNESS });
    if (darkness !== null && darkness <= 0) fail(ctx, 'darkness', '0 より おおきい かずが ひつよう');
    else if (darkness !== null) stage.darkness = darkness;
  }
  // 明かりは暗い膜を抜くためのもの。膜が無いと黙って無視されるので、書かれていたら弾く
  if (o.darkness === undefined && legend !== undefined) {
    for (const [key, entry] of Object.entries(legend)) {
      if (entry.light !== undefined) {
        fail(ctx, `legend.${key}.light`, 'darkness の ない ステージには かけない');
      }
    }
  }

  if (o.intro !== undefined) {
    const introRaw = requireArray(ctx, 'intro', o.intro) ?? [];
    stage.intro = introRaw.map((item, i) => readIntroLine(ctx, `intro[${i}]`, item));
  }

  if (o.outro !== undefined) {
    const outroRaw = requireArray(ctx, 'outro', o.outro) ?? [];
    stage.outro = outroRaw.map((item, i) => readIntroLine(ctx, `outro[${i}]`, item));
  }

  return finish(ctx, stage);
}
