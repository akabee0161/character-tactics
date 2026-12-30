// 壁の小マスを、まわりのマスから「上の面」と「正面」に分けて、重ねる絵を選ぶ（純粋な関数）
import type { StageDef } from '../../engine/schema/stage';
import { cliffPart } from './cliff-art';
import { edgeShape, hash, isWall, terrainAt } from './field';
import type { Quarter } from './field';
import type { Layer } from './ground-art';

export type WallPart = 'top' | 'face';

const QUARTERS: Quarter[] = ['nw', 'ne', 'sw', 'se'];

const inMap = (stage: StageDef, sx: number, sy: number): boolean =>
  sx >= 0 && sy >= 0 && sy < stage.mapRows.length * 2 && sx < stage.mapRows[0]!.length * 2;

/** 上の面を持つマス。wall-face でも、すぐ南が wall-top なら外の壁が続いているので上の面 */
function isTopCell(stage: StageDef, cx: number, cy: number): boolean {
  const t = terrainAt(stage, cx, cy);
  if (t === 'wall-top' || t === 'tower-top' || t === 'throne-hall') return true;
  return t === 'wall-face' && cy + 1 < stage.mapRows.length && terrainAt(stage, cx, cy + 1) === 'wall-top';
}

/** 壁のなかまでない小マスは null。地図の外の小マスは端のマスと同じ */
export function wallPart(stage: StageDef, sx: number, sy: number): WallPart | null {
  const cx = sx >> 1;
  const cy = sy >> 1;
  if (!isWall(terrainAt(stage, cx, cy))) return null;
  if (!isTopCell(stage, cx, cy)) return 'face';
  // 上の面のマスでも、南が壁でないか、北の端で南が正面なら、下半分は正面
  if (sy % 2 === 1 && cy + 1 < stage.mapRows.length
    && (!isWall(terrainAt(stage, cx, cy + 1)) || (cy === 0 && !isTopCell(stage, cx, cy + 1)))) return 'face';
  return 'top';
}

/** 縦に続く正面の中の、いちばん上の小マスの y と長さ */
function faceRun(stage: StageDef, sx: number, sy: number): { top: number; length: number } {
  const face = (y: number) => inMap(stage, sx, y) && wallPart(stage, sx, y) === 'face';
  let top = sy;
  while (face(top - 1)) top--;
  let end = sy;
  while (face(end + 1)) end++;
  return { top, length: end - top + 1 };
}

type BackWall = { from: number; to: number; top: number };
const backWallCache = new WeakMap<StageDef, BackWall[]>();

/** 高さ 48px の正面。小マスの x の範囲（両端を含む）と、上の端の小マスの y */
export function backWalls(stage: StageDef): BackWall[] {
  const cached = backWallCache.get(stage);
  if (cached !== undefined) return cached;
  const out: BackWall[] = [];
  backWallCache.set(stage, out);
  for (let sy = 0; sy < stage.mapRows.length * 2; sy++) {
    for (let sx = 0; sx < stage.mapRows[0]!.length * 2; sx++) {
      if (wallPart(stage, sx, sy) !== 'face') continue;
      const run = faceRun(stage, sx, sy);
      if (run.length !== 3 || run.top !== sy) continue;
      const last = out.at(-1);
      if (last && last.top === sy && last.to === sx - 1) last.to = sx;
      else out.push({ from: sx, to: sx, top: sy });
    }
  }
  return out;
}

const HEIGHTS: Record<number, readonly string[]> = { 1: ['low'], 2: ['high', 'base'], 3: ['high', 'mid', 'base'] };

function faceLayers(stage: StageDef, sx: number, sy: number): Layer[] {
  const run = faceRun(stage, sx, sy);
  // 表は 3 小マスまで。それより高い正面は間を mid でくり返す（ステージ 9・17 の城の入り口の壁は 4 小マス）
  const i = sy - run.top;
  const kind = HEIGHTS[run.length]?.[i] ?? (i === 0 ? 'high' : i === run.length - 1 ? 'base' : 'mid');
  const layers: Layer[] = [{ art: `ground-wall_${kind}_${hash(sx, sy, 81) % 3}` }];
  const open = (x: number) => inMap(stage, x, sy) && wallPart(stage, x, sy) === null;
  if (open(sx - 1)) layers.push({ art: 'ground-wall_end_w' });
  if (open(sx + 1)) layers.push({ art: 'ground-wall_end_e' });
  if (run.length === 3) {
    const wall = backWalls(stage).find((w) => w.top === run.top && w.from <= sx && sx <= w.to);
    if (wall && [wall.from, wall.from + 5, wall.from + 9, wall.to - 9, wall.to - 5, wall.to].includes(sx)) {
      layers.push({ art: `ground-wall_pier_${kind}` });
    }
  }
  return layers;
}

/** 西（縦の壁では北）のマスと目地を省いて、2 マスぶんの長い石にする向き。省かないなら null */
function mergedWith(stage: StageDef, cx: number, cy: number): 'w' | 'n' | null {
  const to = (x: number, y: number): 'w' | 'n' | null => {
    if (hash(x, y, 82) % 3 !== 0) return null;
    if (x > 0 && isTopCell(stage, x - 1, y)) return 'w';
    return y > 0 && isTopCell(stage, x, y - 1) ? 'n' : null;
  };
  const side = to(cx, cy);
  if (side === null) return null;
  // となりも省いていたら、3 マス以上につながるので省かない
  const [nx, ny] = side === 'w' ? [cx - 1, cy] : [cx, cy - 1];
  if (to(nx, ny) !== null) return null;
  // 北の石には、その東のマスも西向きにつながる。両方からつながると L 字の 3 マスになるので、西向きを残す
  if (side === 'n' && nx + 1 < stage.mapRows[0]!.length && isTopCell(stage, nx + 1, ny) && to(nx + 1, ny) === 'w') return null;
  return side;
}

function topLayers(stage: StageDef, sx: number, sy: number): Layer[] {
  const cx = sx >> 1;
  const cy = sy >> 1;
  const merged = mergedWith(stage, cx, cy);
  const [tx, ty] = merged === 'w' ? [cx - 1, cy] : merged === 'n' ? [cx, cy - 1] : [cx, cy];
  const layers: Layer[] = [{ art: `ground-wall_top_${hash(tx, ty, 83) % 3}` }];
  const top = (x: number, y: number) => inMap(stage, x, y) && wallPart(stage, x, y) === 'top';
  if (sx % 2 === 0 && merged !== 'w' && top(sx - 1, sy)) layers.push({ art: 'ground-wall_top_joint_v' });
  if (sy % 2 === 0 && merged !== 'n' && top(sx, sy - 1)) layers.push({ art: 'ground-wall_top_joint_h' });
  const outside = (dx: number, dy: number) => inMap(stage, sx + dx, sy + dy) && !top(sx + dx, sy + dy);
  for (const quarter of QUARTERS) {
    const shape = edgeShape(quarter, outside);
    if (shape !== 'open') layers.push({ art: `ground-wall_top_edge_${shape}`, quarter });
  }
  return layers;
}

/** 壁の小マスに重ねる絵。下から順。壁でなければ空 */
export function wallLayers(stage: StageDef, sx: number, sy: number): Layer[] {
  const part = wallPart(stage, sx, sy);
  if (part === null) return [];
  return part === 'top' ? topLayers(stage, sx, sy) : faceLayers(stage, sx, sy);
}

/** 壁ぎわの影。n は正面のすぐ下、w は壁のすぐ東、corner は壁の南東の角の先。崖も壁と同じ。壁と崖の小マスにはかけない */
export function wallShade(stage: StageDef, sx: number, sy: number): { n: boolean; w: boolean; corner: boolean } {
  const part = (x: number, y: number) => wallPart(stage, x, y) ?? cliffPart(stage, x, y);
  if (part(sx, sy) !== null) return { n: false, w: false, corner: false };
  const n = sy > 0 && part(sx, sy - 1) === 'face';
  const w = sx > 0 && part(sx - 1, sy) !== null;
  const corner = !n && !w && sx > 0 && sy > 0 && part(sx - 1, sy - 1) === 'face' && part(sx, sy - 1) === null;
  return { n, w, corner };
}

/** 上の面の範囲（マップ座標 px）。重ならない長方形で、同じ幅で縦に続く所は 1 つにまとめる。暗いステージで、ここだけ明かりを弱める */
export function wallTops(stage: StageDef): { x: number; y: number; w: number; h: number }[] {
  const out: { x: number; y: number; w: number; h: number }[] = [];
  for (let sy = 0; sy < stage.mapRows.length * 2; sy++) {
    const cols = stage.mapRows[0]!.length * 2;
    for (let sx = 0; sx < cols; sx++) {
      if (wallPart(stage, sx, sy) !== 'top') continue;
      const from = sx;
      while (sx + 1 < cols && wallPart(stage, sx + 1, sy) === 'top') sx++;
      const x = from * 16;
      const w = (sx - from + 1) * 16;
      const above = out.find((r) => r.x === x && r.w === w && r.y + r.h === sy * 16);
      if (above) above.h += 16;
      else out.push({ x, y: sy * 16, w, h: 16 });
    }
  }
  return out;
}
