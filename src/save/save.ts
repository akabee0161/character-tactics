import type { Registry } from '../engine/registry';
import type { CharProgress, StatBonus } from '../core/types';

export const SAVE_KEY = 'character-tactics/save';
export const SAVE_VERSION = 3;

export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export type SaveData = {
  version: number;
  clearedStageIds: string[];
  /** 会話を最後まで読み終えたステージの id。「とばす」を出してよいかの判定に使う */
  readIntroStageIds: string[];
  units: Record<string, CharProgress>;
  /** 後から加わった仲間の ID。加わった順 */
  members: string[];
  /** 受け取った一度きりのごほうびの印 */
  claimed: string[];
  /** 前回「始める」を押したときの出撃の defId。並びのまま。次のステージの最初の出撃に引き継ぐ */
  sortie: string[];
  /** ステージ ID → 一番速いクリアの秒（小数のまま。戦闘の時計）。勝ったときだけ書く。評価は書かず、目安の時間からその場で出す */
  bestTimes: Record<string, number>;
  /** ステージ ID → 守り切るステージで勝った回の、倒れた仲間の最少（人）。守り切るステージの勝ったときだけ書く。評価は書かず人数からその場で出す */
  bestFallen: Record<string, number>;
};

function isFiniteNonNegInt(v: unknown): boolean {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

/** level は1始まりの設計なので、0 は壊れた値として扱う */
function isFinitePositiveInt(v: unknown): boolean {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1;
}

const BONUS_KEYS = ['maxHp', 'power', 'guard', 'speed', 'resist'] as const;

/** 4 つ全部が 0 以上の整数のときだけ読む。それ以外は壊れた値として捨てる */
function readBonus(v: unknown): StatBonus | null {
  if (!isPlainObject(v)) return null;
  const out = { maxHp: 0, power: 0, guard: 0, speed: 0, resist: 0 };
  for (const k of BONUS_KEYS) {
    const n = v[k];
    if (!isFiniteNonNegInt(n)) return null;
    out[k] = n as number;
  }
  return out;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function newSave(reg: Registry): SaveData {
  const units: Record<string, CharProgress> = {};
  for (const id of reg.units.keys()) units[id] = { level: 1, xp: 0 };
  return {
    version: SAVE_VERSION, clearedStageIds: [], readIntroStageIds: [],
    units, members: [], claimed: [], sortie: [], bestTimes: {}, bestFallen: {},
  };
}

/**
 * 壊れたエントリだけを捨て、セーブ全体は捨てない。
 * レジストリに無い ID は無視し、レジストリにあってセーブに無い ID は既定値で補う。
 * これによりコンテンツを足し引きしてもプレイヤーの進行が失われない。
 */
function reconcile(raw: Record<string, unknown>, reg: Registry): SaveData {
  const save = newSave(reg);

  const rawUnits = isPlainObject(raw.units) ? raw.units : {};
  for (const id of reg.units.keys()) {
    const p = rawUnits[id];
    if (!isPlainObject(p) || !isFinitePositiveInt(p.level) || !isFiniteNonNegInt(p.xp)) continue;
    const bonus = readBonus(p.bonus);
    save.units[id] = bonus
      ? { level: p.level as number, xp: p.xp as number, bonus }
      : { level: p.level as number, xp: p.xp as number };
  }

  if (Array.isArray(raw.clearedStageIds)) {
    const known = new Set(reg.stages.map((s) => s.id));
    save.clearedStageIds = raw.clearedStageIds.filter(
      (id): id is string => typeof id === 'string' && known.has(id),
    );
  }

  // 旧セーブにこのフィールドは無い。newSave 由来の [] がそのまま残り、全ステージが未読になる。
  // フィールドを足すだけなら SAVE_VERSION を上げなくてよいのはこのため
  if (Array.isArray(raw.readIntroStageIds)) {
    const known = new Set(reg.stages.map((s) => s.id));
    save.readIntroStageIds = raw.readIntroStageIds.filter(
      (id): id is string => typeof id === 'string' && known.has(id),
    );
  }

  // 旧セーブにこの 3 つ（members・sortie・claimed）は無い。[] のまま残る（SAVE_VERSION は上げない）
  if (Array.isArray(raw.members)) {
    const seen = new Set<string>();
    for (const id of raw.members) {
      if (typeof id === 'string' && reg.units.has(id) && !seen.has(id)) {
        seen.add(id);
        save.members.push(id);
      }
    }
  }
  if (Array.isArray(raw.sortie)) {
    const seen = new Set<string>();
    for (const id of raw.sortie) {
      if (typeof id === 'string' && reg.units.has(id) && !seen.has(id)) {
        seen.add(id);
        save.sortie.push(id);
      }
    }
  }
  // 旧セーブに bestTimes は無い（記録なし）。壊れた項目だけ捨てる
  if (isPlainObject(raw.bestTimes)) {
    const known = new Set(reg.stages.map((s) => s.id));
    for (const [id, v] of Object.entries(raw.bestTimes)) {
      if (known.has(id) && typeof v === 'number' && Number.isFinite(v) && v > 0) save.bestTimes[id] = v;
    }
  }
  // 旧セーブに bestFallen は無い（記録なし）。壊れた項目だけ捨てる。0 人は有効な記録
  if (isPlainObject(raw.bestFallen)) {
    const known = new Set(reg.stages.map((s) => s.id));
    for (const [id, v] of Object.entries(raw.bestFallen)) {
      if (known.has(id) && typeof v === 'number' && Number.isInteger(v) && v >= 0) save.bestFallen[id] = v;
    }
  }
  if (Array.isArray(raw.claimed)) {
    save.claimed = raw.claimed.filter((id): id is string => typeof id === 'string');
  }

  return save;
}

export function loadSave(storage: StorageLike, reg: Registry): SaveData | null {
  const raw = storage.getItem(SAVE_KEY);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) return null;
    // 旧セーブはマイグレーションせず読み捨てる（設計書 9 節）
    if (parsed.version !== SAVE_VERSION) return null;
    if (!isPlainObject(parsed.units)) return null;
    return reconcile(parsed, reg);
  } catch {
    return null;
  }
}

/** 保存できたら true。localStorage が例外を投げる環境では false */
export function writeSave(storage: StorageLike, data: SaveData): boolean {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
