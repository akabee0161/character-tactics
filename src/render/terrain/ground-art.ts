// 小マス（16px）ごとに重ねる地面の絵を選ぶ（純粋な関数）。絵の名前は assets/images/<名前>.png
import type { StageDef } from '../../engine/schema/stage';
import { edgeShape, fringeLayers, groundAt, hash, terrainAt } from './field';
import { floorLayers } from './floor-art';
import { wallLayers, wallPart } from './wall-art';
import type { Ground, Quarter } from './field';

/**
 * 重ねる 1 枚。quarter があれば、絵の中のその角（8×8）だけを、小マスの同じ角に描く。
 * half があれば、小マスの左右の半分（8×16）だけを同じ位置に描く。
 * dx, dy は飾りを置く位置のずれ（px）
 */
export type Layer = { art: string; quarter?: Quarter; half?: 'w' | 'e'; deco?: true; dx?: number; dy?: number };

const QUARTERS: Quarter[] = ['nw', 'ne', 'sw', 'se'];

/** 絵の種類ごとの通りの数 */
const VARIANTS: Record<string, number> = {
  grass: 6, grass_lt: 6, undergrowth: 4, dirt: 4, gravel: 4, gravel_wet: 4, water: 2, ford: 2,
};

/** 同じ絵が並ばないよう、小マスの番号で通りを選ぶ */
function variant(name: string, sx: number, sy: number): string {
  return `ground-${name}_${hash(sx, sy, 5) % VARIANTS[name]!}`;
}

/** 下の地面の上に name を重ねる。地の外に接する角は、ふちの絵にする */
function patchLayers(name: string, sx: number, sy: number, isOutside: (dx: number, dy: number) => boolean): Layer[] {
  const full = variant(name, sx, sy);
  const shapes = QUARTERS.map((q) => ({ q, shape: edgeShape(q, isOutside) }));
  if (shapes.every((s) => s.shape === 'open')) return [{ art: full }];
  return shapes.map(({ q, shape }) => ({ art: shape === 'open' ? full : `ground-${name}_${shape}`, quarter: q }));
}

/** 明るい草の小マス。壁などの、新しい地面の無いマスのまわりには作らない */
function isLightGrass(stage: StageDef, sx: number, sy: number): boolean {
  // 地図の外は端の小マスと同じにして、端にふちを作らない
  const x = Math.max(0, Math.min(stage.mapRows[0]!.length * 2 - 1, sx));
  const y = Math.max(0, Math.min(stage.mapRows.length * 2 - 1, sy));
  if (groundAt(stage, x, y) !== 'grass') return false;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) if (groundAt(stage, x + dx, y + dy) === null) return false;
  }
  return Math.sin(x * 0.4 + y * 0.16) + Math.sin(y * 0.45 - x * 0.13 + 1.3) + Math.sin((x + y) * 0.24 + 0.6) > 0.9;
}

/** 草の小マス 60 のうち、花 2・草むら 3・小石 1 */
const GRASS_DECO = [0, 2, 3, 3, 3, 4];

/** 飾り。ユニットが目立つよう、草の上は少なくする */
function decoLayers(stage: StageDef, sx: number, sy: number): Layer[] {
  const terrain = terrainAt(stage, Math.floor(sx / 2), Math.floor(sy / 2));
  if (terrain === 'plain') {
    const deco = GRASS_DECO[hash(sx, sy, 91) % 60];
    return deco === undefined ? [] : [{ art: `ground-deco_grass_${deco}`, deco: true }];
  }
  if (terrain !== 'forest') return [];
  // 下草: 6 のうち、シダ 2・草むら 3。列に見えないよう少しずらす
  const k = hash(sx, sy, 17) % 6;
  if (k === 5) return [];
  return [{ art: `ground-deco_grass_${k < 2 ? 5 : 3}`, deco: true, dx: (hash(sx, sy, 3) % 5) - 2, dy: (hash(sx, sy, 4) % 5) - 2 }];
}

/** 小マス（sx, sy）に重ねる絵。下から順。壁でもなく新しい地面も無い地形は空 */
export function groundLayers(stage: StageDef, sx: number, sy: number): Layer[] {
  if (wallPart(stage, sx, sy) !== null) return wallLayers(stage, sx, sy);
  const ground = groundAt(stage, sx, sy);
  if (ground === null) return [];
  if (ground === 'floor') return floorLayers(stage, sx, sy);
  const at = (dx: number, dy: number) => groundAt(stage, sx + dx, sy + dy);
  /** となりが、新しい地面を持つ、条件に合う小マスか。無い地形（null）の側にはふちを作らない */
  const beside = (match: (g: Ground) => boolean) => (dx: number, dy: number) => {
    const g = at(dx, dy);
    return g !== null && match(g);
  };
  const isLand = (g: Ground) => g === 'grass' || g === 'undergrowth';
  const isWater = (g: Ground) => g === 'water' || g === 'ford';
  /** 草のふちがかぶさる側。村は今の絵のままで、その背景が草 */
  const grassSide = (dx: number, dy: number) =>
    beside(isLand)(dx, dy) || terrainAt(stage, Math.floor((sx + dx) / 2), Math.floor((sy + dy) / 2)) === 'village';
  const layers: Layer[] = [];

  if (ground === 'grass') {
    layers.push({ art: variant('grass', sx, sy) });
    if (isLightGrass(stage, sx, sy)) {
      layers.push(...patchLayers('grass_lt', sx, sy, (dx, dy) => at(dx, dy) !== null && !isLightGrass(stage, sx + dx, sy + dy)));
    }
  } else if (ground === 'undergrowth') {
    layers.push({ art: variant('grass', sx, sy) });
    layers.push(...patchLayers('undergrowth', sx, sy, beside((g) => g !== 'undergrowth')));
  } else if (ground === 'gravel-wet') {
    layers.push({ art: variant('gravel', sx, sy) });
    layers.push(...patchLayers('gravel_wet', sx, sy, beside((g) => g === 'gravel')));
  } else if (ground === 'water') {
    layers.push({ art: variant('ford', sx, sy) });
    layers.push(...patchLayers('water', sx, sy, beside((g) => g === 'ford')));
  } else {
    layers.push({ art: variant(ground, sx, sy) });
  }

  if (ground === 'dirt' || ground === 'gravel' || ground === 'gravel-wet') {
    layers.push(...fringeLayers('fringe_grass', grassSide));
  }
  // 床に接する水には岸を作らず、すぐ北が床なら石橋の側面を重ねる
  if (isWater(ground)) {
    layers.push(...fringeLayers('shore_mud_fresh', beside((g) => !isWater(g) && g !== 'floor')));
    if (at(0, -1) === 'floor') layers.push({ art: 'ground-bridge_side' });
  }
  layers.push(...decoLayers(stage, sx, sy));
  return layers;
}
