// 崖の小マスを、まわりのマスから「上の面」と「切り立った面」に分けて、重ねる絵を選ぶ（純粋な関数）
import type { StageDef } from '../../engine/schema/stage';
import { hash, patchLayers, terrainAt, variant } from './field';
import type { Layer } from './ground-art';
import type { WallPart } from './wall-art';

const isCliff = (stage: StageDef, cx: number, cy: number): boolean => terrainAt(stage, cx, cy) === 'cliff';

/**
 * 崖でない小マスは null。南が崖でないマスは面になる。
 * すぐ北も崖なら上下の小マスとも面（32px）、そうでなければ下の小マスだけ（16px）
 */
export function cliffPart(stage: StageDef, sx: number, sy: number): WallPart | null {
  const cx = sx >> 1;
  const cy = sy >> 1;
  if (!isCliff(stage, cx, cy)) return null;
  if (cy + 1 >= stage.mapRows.length || isCliff(stage, cx, cy + 1)) return 'top';
  const high = cy > 0 && isCliff(stage, cx, cy - 1);
  return high || sy % 2 === 1 ? 'face' : 'top';
}

/** 面の小マスに重ねる絵。高さは 1 小マスか 2 小マス */
function faceLayers(stage: StageDef, sx: number, sy: number): Layer[] {
  const face = (y: number) => y >= 0 && y < stage.mapRows.length * 2 && cliffPart(stage, sx, y) === 'face';
  const kind = face(sy - 1) ? 'base' : face(sy + 1) ? 'high' : 'low';
  const layers: Layer[] = [{ art: `ground-cliff_${kind}_${hash(sx, sy, 85) % 3}` }];
  const open = (x: number) => x >= 0 && x < stage.mapRows[0]!.length * 2 && cliffPart(stage, x, sy) === null;
  if (open(sx - 1)) layers.push({ art: 'ground-cliff_end_w' });
  if (open(sx + 1)) layers.push({ art: 'ground-cliff_end_e' });
  return layers;
}

/** 上の面。下に砂利を敷き、崖でない側のふちを欠けさせる。地図の外は崖が続く */
function topLayers(stage: StageDef, sx: number, sy: number): Layer[] {
  const outside = (dx: number, dy: number) => {
    const x = sx + dx;
    const y = sy + dy;
    return x >= 0 && y >= 0 && x < stage.mapRows[0]!.length * 2 && y < stage.mapRows.length * 2
      && !isCliff(stage, x >> 1, y >> 1);
  };
  return [{ art: variant('gravel', sx, sy) }, ...patchLayers('cliff_top', sx, sy, outside)];
}

/** 崖の小マスに重ねる絵。下から順。崖でなければ空 */
export function cliffLayers(stage: StageDef, sx: number, sy: number): Layer[] {
  const part = cliffPart(stage, sx, sy);
  if (part === null) return [];
  return part === 'top' ? topLayers(stage, sx, sy) : faceLayers(stage, sx, sy);
}
