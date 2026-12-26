// 地図から地面の種類とふちの形を読む規則（純粋な関数）
import type { StageDef } from '../../engine/schema/stage';
import { DEFAULT_LEGEND } from '../../engine/schema/stage-map';
import type { LegendEntry } from '../../engine/schema/stage-map';
import type { Terrain } from '../../engine/schema/terrain';

/** 小マスの大きさ（px）。1 マス（32px）は 2×2 小マス */
export const SUB = 16;

export type Ground = 'grass' | 'dirt' | 'gravel' | 'gravel-wet' | 'water' | 'ford' | 'undergrowth' | 'floor';
export type EdgeShape = 'open' | 'h' | 'v' | 'outer' | 'inner';
export type Quarter = 'nw' | 'ne' | 'sw' | 'se';

// 最後の値だけを変えた 2 回の呼び出しは下の桁が連動する。同じマスで 2 つ目を決めるときは、同じ値の上の桁を使う
/** 0 以上の整数。同じ値の並びからは、いつも同じ数 */
export function hash(...values: number[]): number {
  let n = 2166136261;
  for (const v of values) {
    n = Math.imul(n ^ (v & 0xffff), 16777619) >>> 0;
    n = (n ^ (n >>> 13)) >>> 0;
  }
  return n;
}

function entryAt(stage: StageDef, cx: number, cy: number): LegendEntry | undefined {
  const ch = stage.mapRows[cy]?.[cx];
  return ch === undefined ? undefined : (stage.legend ?? DEFAULT_LEGEND)[ch];
}

/** マスの地形。地図の外は端のマスと同じ */
export function terrainAt(stage: StageDef, cx: number, cy: number): Terrain | null {
  const y = Math.max(0, Math.min(stage.mapRows.length - 1, cy));
  const x = Math.max(0, Math.min((stage.mapRows[y]?.length ?? 1) - 1, cx));
  return entryAt(stage, x, y)?.terrain ?? null;
}

/** そのマスに人が立てるか。地図の外は立てない */
export function canStand(stage: StageDef, cx: number, cy: number): boolean {
  return entryAt(stage, cx, cy)?.walkable === true;
}

/** 地面を持つ地形 → 地面の種類。木と岩の下は草。建物や野営地の物の下は、まわりに合わせた地面 */
const GROUND: Partial<Record<Terrain, Ground>> = {
  plain: 'grass', tree: 'grass', rock: 'grass', forest: 'undergrowth',
  dirt: 'dirt', gravel: 'gravel', 'gravel-wet': 'gravel-wet', water: 'water', ford: 'ford',
  'floor-stone': 'floor', pillar: 'floor', candelabra: 'floor', carpet: 'floor', 'magic-circle': 'floor',
  'altar-top': 'floor', 'altar-front': 'floor',
  village: 'grass', 'village-gravel': 'gravel', 'house-door': 'grass', 'house-roof': 'grass', 'house-wall': 'grass', 'house-window': 'grass',
  'fence-post': 'grass', palisade: 'grass', 'stone-block': 'gravel', tent: 'dirt', campfire: 'dirt', lamp: 'dirt',
};

/** 壁のなかま。地面は持たず（null）、wall-art.ts がまわりのマスから上の面と正面に分ける */
const WALL: ReadonlySet<Terrain> = new Set<Terrain>([
  'wall-top', 'wall-face', 'gate-door', 'gate-door-l', 'gate-door-r', 'tower-top', 'tower-front', 'throne-hall',
]);

export function isWall(t: Terrain | null): boolean {
  return t !== null && WALL.has(t);
}

export function groundOf(terrain: Terrain): Ground | null {
  return GROUND[terrain] ?? null;
}

/** 小マス（sx, sy）の地面。壁・崖と、地形の無いマスは null */
export function groundAt(stage: StageDef, sx: number, sy: number): Ground | null {
  const t = terrainAt(stage, Math.floor(sx / 2), Math.floor(sy / 2));
  return t === null ? null : groundOf(t);
}

/**
 * 小マスの角 q に重ねるふちの形。isOutside(dx, dy) は、そのとなりの小マスが地の外か。
 * 上下が外なら h、左右が外なら v、両方なら outer、斜めだけなら inner
 */
export function edgeShape(q: Quarter, isOutside: (dx: number, dy: number) => boolean): EdgeShape {
  const dx = q === 'nw' || q === 'sw' ? -1 : 1;
  const dy = q === 'nw' || q === 'ne' ? -1 : 1;
  const v = isOutside(0, dy);
  const h = isOutside(dx, 0);
  if (v && h) return 'outer';
  if (v) return 'h';
  if (h) return 'v';
  return isOutside(dx, dy) ? 'inner' : 'open';
}

const QUARTERS: Quarter[] = ['nw', 'ne', 'sw', 'se'];

/** 下の地面にかぶさるふち（草・岸・縁石）。外に接する角だけ */
export function fringeLayers(name: string, isOutside: (dx: number, dy: number) => boolean): { art: string; quarter: Quarter }[] {
  return QUARTERS.flatMap((q) => {
    const shape = edgeShape(q, isOutside);
    return shape === 'open' ? [] : [{ art: `ground-${name}_${shape}`, quarter: q }];
  });
}

/** 絵の種類ごとの通りの数 */
const VARIANTS: Record<string, number> = {
  grass: 6, grass_lt: 6, undergrowth: 4, dirt: 4, gravel: 4, gravel_wet: 4, water: 2, ford: 2, cliff_top: 4,
};

/** 同じ絵が並ばないよう、小マスの番号で通りを選ぶ */
export function variant(name: string, sx: number, sy: number): string {
  return `ground-${name}_${hash(sx, sy, 5) % VARIANTS[name]!}`;
}

/** 下の地面の上に name を重ねる。地の外に接する角は、ふちの絵にする */
export function patchLayers(name: string, sx: number, sy: number, isOutside: (dx: number, dy: number) => boolean): { art: string; quarter?: Quarter }[] {
  const full = variant(name, sx, sy);
  const shapes = QUARTERS.map((q) => ({ q, shape: edgeShape(q, isOutside) }));
  if (shapes.every((s) => s.shape === 'open')) return [{ art: full }];
  return shapes.map(({ q, shape }) => ({ art: shape === 'open' ? full : `ground-${name}_${shape}`, quarter: q }));
}
