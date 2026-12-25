// 床の小マスに重ねる絵（敷石・じゅうたん・魔法陣・縁石）を選ぶ（純粋な関数）
import type { StageDef } from '../../engine/schema/stage';
import { fringeLayers, groundAt, hash, terrainAt } from './field';
import type { Quarter } from './field';
import type { Layer } from './ground-art';

/** 敷石の幅 px。小マスより広いので、1 つの小マスに石の境は 1 つまで */
const WIDTHS = [24, 24, 32, 32, 40];
/** 石の明るさ（0 = 中、1 = 明、2 = 暗）。6：2：2 */
const TONES = [0, 0, 0, 0, 0, 0, 1, 1, 2, 2];

/** 小マスの行 sy で、左から px の位置にある石。start はその石の左端 px */
function stoneAt(sy: number, px: number): { index: number; start: number; end: number } {
  let start = -8 * (hash(sy, 61) % 3);
  for (let index = 0; ; index++) {
    const end = start + WIDTHS[hash(sy, index, 62) % WIDTHS.length]!;
    if (px < end) return { index, start, end };
    start = end;
  }
}

function slabLayers(sx: number, sy: number): Layer[] {
  const left = sx * 16;
  const art = (index: number) => `ground-floor_${TONES[hash(sy, index, 63) % TONES.length]}_${hash(sx, sy, 64) % 2}`;
  const stone = stoneAt(sy, left);
  if (stone.end === left + 8) {
    return [{ art: art(stone.index), half: 'w' }, { art: art(stone.index + 1), half: 'e' }, { art: 'ground-floor_joint_8' }];
  }
  const layers: Layer[] = [{ art: art(stone.index) }];
  // 地図の左の端の石は、切れ目でなく端から始まる
  if (stone.start === left && sx > 0) layers.push({ art: 'ground-floor_joint_0' });
  return layers;
}

function carpetLayers(stage: StageDef, sx: number, sy: number): Layer[] {
  const cx = sx >> 1;
  const cy = sy >> 1;
  const isCarpet = (x: number, y: number) => terrainAt(stage, x, y) === 'carpet';
  const west = terrainAt(stage, (sx - 1) >> 1, cy) === 'carpet';
  const east = terrainAt(stage, (sx + 1) >> 1, cy) === 'carpet';
  const part = !west ? 'w' : !east ? 'e' : 'm';
  const end = terrainAt(stage, cx, (sy + 1) >> 1) !== 'carpet';
  const layers: Layer[] = [{ art: end ? `ground-carpet_end_${part}` : `ground-carpet_${part}` }];

  // ひし形は帯の真ん中の線に、マスごとに 1 つ。南の端のマスは金の線と重なるので置かない
  if (cy + 1 >= stage.mapRows.length || !isCarpet(cx, cy + 1)) return layers;
  let from = cx;
  while (from > 0 && isCarpet(from - 1, cy)) from--;
  let to = cx;
  while (to + 1 < stage.mapRows[cy]!.length && isCarpet(to + 1, cy)) to++;
  const mid = from + to + 1; // 帯の真ん中の線にある小マスの境
  if (sx !== mid - 1 && sx !== mid) return layers;
  const quarter = `${sy % 2 === 0 ? 'n' : 's'}${sx < mid ? 'w' : 'e'}` as Quarter;
  layers.push({ art: `ground-carpet_${from === to ? 'small' : 'big'}_${quarter}` });
  return layers;
}

/** 床の小マス（sx, sy）に重ねる絵。下から順 */
export function floorLayers(stage: StageDef, sx: number, sy: number): Layer[] {
  const terrain = terrainAt(stage, sx >> 1, sy >> 1);
  const layers = slabLayers(sx, sy);
  // 床が水・土・草に接する側は縁石
  layers.push(...fringeLayers('floor_edge', (dx, dy) => {
    const g = groundAt(stage, sx + dx, sy + dy);
    return g !== null && g !== 'floor';
  }));
  if (terrain === 'carpet') layers.push(...carpetLayers(stage, sx, sy));
  if (terrain === 'magic-circle') {
    layers.push({ art: `ground-magic_ring_${sy % 2 === 0 ? 'n' : 's'}${sx % 2 === 0 ? 'w' : 'e'}` });
  }
  const h = hash(sx, sy, 65);
  if (terrain === 'floor-stone' && h % 20 === 0) {
    layers.push({ art: `ground-deco_floor_${(h >>> 8) % 4}`, deco: true });
  }
  return layers;
}
