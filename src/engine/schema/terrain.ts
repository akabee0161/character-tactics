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

const names = (prefix: string, keys: readonly (string | number)[]): string[] => keys.map((k) => `${prefix}_${k}.png`);
const upTo = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
const EDGES = ['h', 'v', 'outer', 'inner'] as const;

const GRASS = [...names('ground-grass', upTo(6)), ...names('ground-grass_lt', [...upTo(6), ...EDGES]), ...names('ground-deco_grass', upTo(6))];
const FRINGE = names('ground-fringe_grass', EDGES);
const GRAVEL = [...names('ground-gravel', upTo(4)), ...FRINGE];
const FORD = [...names('ground-ford', upTo(2)), ...names('ground-shore_mud_fresh', EDGES), 'ground-bridge_side.png'];
const QUARTERS = ['nw', 'ne', 'sw', 'se'] as const;
const FLOOR = [
  ...names('ground-floor', ['0_0', '0_1', '1_0', '1_1', '2_0', '2_1']), ...names('ground-floor_joint', [0, 8]),
  ...names('ground-floor_edge', EDGES),
];
const CARPET = [
  ...FLOOR, ...names('ground-carpet', ['w', 'e', 'm']), ...names('ground-carpet_end', ['w', 'e', 'm']),
  ...names('ground-carpet_small', QUARTERS), ...names('ground-carpet_big', QUARTERS),
];
const CLIFF = [
  ...GRAVEL, ...names('ground-cliff_top', [...upTo(4), ...EDGES]),
  ...['low', 'high', 'base'].flatMap((k) => names(`ground-cliff_${k}`, upTo(3))), ...names('ground-cliff_end', ['w', 'e']),
];
const DIRT = [...names('ground-dirt', upTo(4)), ...FRINGE];
const VILLAGE = ['stand-village.png', 'stand-village_visited.png'];
const HOUSE = [...GRASS, 'stand-house_w.png', 'stand-house_e.png'];
const WALL = [
  'stand-banner.png',
  ...names('ground-wall_top', [...upTo(3), 'joint_v', 'joint_h']), ...names('ground-wall_top_edge', EDGES),
  ...['low', 'high', 'mid', 'base'].flatMap((k) => names(`ground-wall_${k}`, upTo(3))),
  ...names('ground-wall_end', ['w', 'e']), ...names('ground-wall_pier', ['high', 'mid', 'base']),
];

/** 新しい描き方の地形が使う地面と立つ物の画像。起動時に欠けを確かめるための一覧（選び方は src/render/terrain/） */
const NEW_ART: Partial<Record<Terrain, readonly string[]>> = {
  plain: GRASS,
  tree: [...GRASS, ...names('stand-tree', upTo(3)), ...names('stand-bush', upTo(3))],
  rock: [...GRASS, ...names('stand-boulder', upTo(5))],
  forest: [...names('ground-grass', upTo(6)), ...names('ground-undergrowth', [...upTo(4), ...EDGES]), ...names('ground-deco_grass', [3, 5])],
  dirt: DIRT,
  gravel: GRAVEL,
  'gravel-wet': [...GRAVEL, ...names('ground-gravel_wet', [...upTo(4), ...EDGES])],
  water: [...FORD, ...names('ground-water', [...upTo(2), ...EDGES])],
  ford: FORD,
  'floor-stone': [...FLOOR, ...names('ground-deco_floor', upTo(4))],
  pillar: [...FLOOR, 'stand-pillar.png'],
  candelabra: [...FLOOR, 'stand-candelabra.png'],
  carpet: CARPET,
  'magic-circle': [...FLOOR, ...names('ground-magic_ring', QUARTERS)],
  'altar-top': FLOOR,
  'altar-front': [...FLOOR, 'stand-altar_high.png', 'stand-altar_low.png'],
  cliff: CLIFF,
  village: [...GRASS, ...VILLAGE],
  'village-gravel': [...GRAVEL, ...VILLAGE],
  'house-door': HOUSE,
  'house-roof': GRASS,
  'house-wall': HOUSE,
  'house-window': HOUSE,
  'fence-post': [...GRASS, 'stand-fence_h.png', 'stand-fence_v.png'],
  palisade: [...GRASS, ...names('stand-palisade', upTo(2))],
  'stone-block': [...GRAVEL, ...names('stand-stone', upTo(3))],
  tent: [...DIRT, ...names('stand-tent', upTo(2))],
  campfire: [...DIRT, 'stand-campfire.png'],
  lamp: [...DIRT, 'stand-lamp.png'],
  'wall-top': WALL,
  'wall-face': WALL,
  'gate-door': WALL,
  'gate-door-l': [...WALL, 'stand-gate.png'],
  'gate-door-r': WALL,
  'tower-top': WALL,
  'tower-front': [...WALL, 'stand-tower.png'],
  'throne-hall': [...WALL, 'stand-throne.png'],
};

export function newArtImages(t: Terrain): readonly string[] {
  return NEW_ART[t] ?? [];
}

/** 今の絵の画像名（assets/images 内のファイル名） */
export function oldTileImage(t: Terrain): string {
  return `tile-${t}.png`;
}
