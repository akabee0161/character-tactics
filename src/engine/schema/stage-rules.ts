import type { Vec2 } from './base';
import { fail, requireArray, requireEnum, requireNumber, requireObject, requireString, requireVec2 } from './validate';
import type { Ctx } from './validate';

export type AiDef =
  | { kind: 'sentry'; sightRange: number }
  | { kind: 'aggressive' }
  /** 持ち場から動かない。射程に入った相手は攻撃する（ボス） */
  | { kind: 'static' }
  | { kind: 'guard'; post: Vec2; leash: number; sightRange: number };

export const AI_KINDS: readonly AiDef['kind'][] = ['sentry', 'aggressive', 'guard', 'static'];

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
 * - boss: 敵の側の defId が倒れたら勝ち。手下と出ていない波が残っていてもよい
 */
export type VictoryCond =
  | ReachCond
  | { type: 'survive'; seconds: number }
  | { type: 'annihilate' }
  | { type: 'boss'; defId: string };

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

export type PlacementDef = {
  /** この y 以上（画面で下）なら配置できる */
  minY: number;
  /** ステージ開始時の味方の初期位置。roster より少なければ先頭から繰り返す */
  starts: Vec2[];
};

export function readAiDef(ctx: Ctx, path: string, v: unknown): AiDef {
  const o = requireObject(ctx, path, v);
  if (!o) return { kind: 'aggressive' };
  const kind = requireEnum(ctx, `${path}.kind`, o.kind, AI_KINDS);
  switch (kind) {
    case 'static':
      return { kind: 'static' };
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

export function readVictory(ctx: Ctx, v: unknown): VictoryCond {
  const fallback: ReachCond = { type: 'reach', pos: { x: 0, y: 0 }, radius: 1, by: 'any' };
  const o = requireObject(ctx, 'victory', v);
  if (!o) return fallback;
  const type = requireEnum(ctx, 'victory.type', o.type, ['reach', 'survive', 'annihilate', 'boss'] as const);
  if (type === null) return fallback;
  if (type === 'annihilate') return { type: 'annihilate' };
  if (type === 'boss') return { type: 'boss', defId: requireString(ctx, 'victory.defId', o.defId) ?? '' };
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

export function readDefeat(ctx: Ctx, v: unknown): DefeatCond[] {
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

export function readPlacement(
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
export function readWaves(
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
