import type { Vec2 } from './base';
import { TERRAINS } from './terrain';
import type { Terrain } from './terrain';
import { fail, requireArray, requireBoolean, requireNumber, requireObject, requireString } from './validate';
import type { Ctx } from './validate';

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
 * mapRows の1文字が何を表すか。terrain は地形の名前（TERRAINS）。null なら単色で描く。
 * speed はそのマスでの移動の速さの倍率（MIN_TILE_SPEED 以上 1 以下）。省略時は 1 で、書かれたときだけ入る
 * light はそのマスにある明かり（燭台・たき火など）の輪の半径 px。歩けないマスにも書ける。darkness のあるステージだけ
 */
export type LegendEntry = { terrain: Terrain | null; walkable: boolean; speed?: number; light?: number };
export type Legend = Record<string, LegendEntry>;

/** legend を書かないステージの既定。'.' 歩ける / '#' 歩けない、どちらも単色 */
export const DEFAULT_LEGEND: Legend = Object.freeze({
  '.': Object.freeze({ terrain: null, walkable: true }),
  '#': Object.freeze({ terrain: null, walkable: false }),
}) as Legend;

export function readMapRows(ctx: Ctx, v: unknown, legend: Legend): string[] {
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

function readTerrain(ctx: Ctx, path: string, v: unknown): Terrain | null {
  const name = requireString(ctx, path, v);
  if (name === null) return null;
  if (!(TERRAINS as readonly string[]).includes(name)) {
    fail(ctx, path, `知らない 地形: ${name}`);
    return null;
  }
  return name as Terrain;
}

export function readLegend(ctx: Ctx, v: unknown): Legend | undefined {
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
    const terrain = e.terrain === null ? null : readTerrain(ctx, `${path}.terrain`, e.terrain);
    const walkable = requireBoolean(ctx, `${path}.walkable`, e.walkable);
    if (walkable === null) continue;
    const entry: LegendEntry = { terrain, walkable };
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

export function isWalkableCell(cell: number, mapRows: string[], legend: Legend, pos: Vec2): boolean {
  const cx = Math.floor(pos.x / cell);
  const cy = Math.floor(pos.y / cell);
  const row = mapRows[cy];
  if (row === undefined || cx < 0 || cx >= row.length) return false;
  return legend[row[cx]!]?.walkable === true;
}
