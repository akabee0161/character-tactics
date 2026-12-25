/**
 * legend の terrain に書ける地形の名前。絵の選び方は描画の側（src/render/terrain/）が決める。
 * 新しい絵がまだ無い地形は、今の画像（oldTileImage）を敷く
 */
export const TERRAINS = [
  'plain', 'dirt', 'gravel', 'gravel-wet', 'water', 'ford', 'forest', 'tree', 'rock',
  'village', 'village-gravel', 'house-door', 'house-roof', 'house-wall', 'house-window',
  'tent', 'campfire', 'lamp', 'fence-post', 'palisade', 'cliff', 'stone-block',
  'wall-top', 'wall-face', 'floor-stone', 'pillar', 'candelabra', 'carpet', 'magic-circle',
  'altar-top', 'altar-front', 'gate-door', 'gate-door-l', 'gate-door-r',
  'throne-hall', 'tower-top', 'tower-front',
] as const;

export type Terrain = (typeof TERRAINS)[number];

/** 今の絵の画像名（assets/images 内のファイル名） */
export function oldTileImage(t: Terrain): string {
  return `tile-${t}.png`;
}
