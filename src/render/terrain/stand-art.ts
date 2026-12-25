// マスからはみ出して立つ物（木・茂み・岩・柱・祭壇など）を、地図とマスの番号から選ぶ（純粋な関数）。絵の名前は assets/images/<名前>.png
import type { StageDef } from '../../engine/schema/stage';
import type { Terrain } from '../../engine/schema/terrain';
import { canStand, groundOf, hash, isWall, terrainAt } from './field';
import { backWalls } from './wall-art';

/** x = 絵の真ん中、bottom = 絵の下の端、foot = 並べる順の足もと（どれもマップの px） */
export type Stand = { art: string; x: number; bottom: number; foot: number };

const CELL = 32;
/** 絵の下の端は、根元のマスの下の端よりこれだけ下（影のぶん。forge の types/stand/SPEC.md） */
const BELOW_FOOT = 4;

/** 今の絵の代わりに、新しい地面と物で描ける地形か。false なら今の絵を敷く */
export function hasNewArt(t: Terrain): boolean {
  return groundOf(t) !== null || isWall(t) || t === 'cliff';
}

/** 高い木を置くマス: 北に人が立てず村でもなく、いちばん北の行か、1 マスおき。村は訪ねる目的地なので隠さない */
function isTall(stage: StageDef, cx: number, cy: number): boolean {
  if (cy < 0 || terrainAt(stage, cx, cy) !== 'tree' || canStand(stage, cx, cy - 1)) return false;
  if (cy === 0) return true;
  const north = terrainAt(stage, cx, cy - 1);
  return north !== 'village' && north !== 'village-gravel' && (cx + cy) % 2 === 0;
}

/** -m..m のずれ */
function jitter(cx: number, cy: number, salt: number, m: number): number {
  return (hash(cx, cy, salt) % (m * 2 + 1)) - m;
}

function treeStands(stage: StageDef, cx: number, cy: number): Stand[] {
  const s = hash(cx, cy, 71);
  const mid = cx * CELL + CELL / 2;
  const end = (cy + 1) * CELL;
  if (isTall(stage, cx, cy)) {
    const dy = jitter(cx, cy, 32, 2);
    return [{ art: `stand-tree_${(s >>> 6) % 3}`, x: mid + jitter(cx, cy, 31, 4), bottom: end + BELOW_FOOT + dy, foot: end - 2 + dy }];
  }
  // 北が高い木なら、幹を隠さないよう手前に 2 つ。ほかは 3 つで埋める
  const places: [number, number][] = isTall(stage, cx, cy - 1) ? [[-7, -2], [7, -1]] : [[-7, -12], [7, -9], [0, 0]];
  return places.map(([px, py], i) => {
    const bottom = end + BELOW_FOOT + py + jitter(cx, cy, 33 + i * 2, 2);
    // 茂みの絵の下 9 行は影と余白
    return { art: `stand-bush_${(s >>> (i * 3)) % 3}`, x: mid + px + jitter(cx, cy, 34 + i * 2, 4), bottom, foot: Math.min(end, bottom - 6) };
  });
}

/** 岩のマス。まとまった岩が同じ形の列に見えないよう、大きな岩 1 つか、中と小の 2 つを、少しずらして置く */
function rockStands(stage: StageDef, cx: number, cy: number): Stand[] {
  const s = hash(cx, cy, 71);
  const mid = cx * CELL + CELL / 2;
  const end = (cy + 1) * CELL;
  const at = (art: number, dx: number, up: number): Stand =>
    ({ art: `stand-boulder_${art}`, x: mid + dx, bottom: end + BELOW_FOOT - up, foot: end - 2 - up });
  const isRock = (dx: number, dy: number): boolean => terrainAt(stage, cx + dx, cy + dy) === 'rock';
  const alone = ![[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dy]) => isRock(dx!, dy!));
  // 1 マスおきに必ず大きな岩。残りも 4 つに 1 つは大きな岩にして、市松模様に見えるのを崩す
  if (alone || (cx + cy) % 2 === 0 || (s >>> 4) % 4 === 0) return [at(s % 3, jitter(cx, cy, 41, 2), (s >>> 8) % 4)];
  // 中の岩を奥に、小の岩を反対側の手前に
  const side = (s >>> 12) % 2 === 0 ? 1 : -1;
  return [at(3, -4 * side + jitter(cx, cy, 42, 1), 4 + ((s >>> 8) % 5)), at(4, 8 * side + jitter(cx, cy, 43, 1), (s >>> 16) % 3)];
}

/** 根元が (cx, cy) から東へ w マスの物。x は根元の真ん中 */
function rooted(art: string, cx: number, cy: number, w = 1): Stand {
  const end = (cy + 1) * CELL;
  return { art: `stand-${art}`, x: cx * CELL + (w * CELL) / 2, bottom: end + BELOW_FOOT, foot: end - 2 };
}

/** (cx, cy) から東へ、条件に合うマスが続く数 */
function runEast(stage: StageDef, cx: number, cy: number, match: (t: Terrain | null) => boolean): number {
  let w = 0;
  while (cx + w < stage.mapRows[cy]!.length && match(terrainAt(stage, cx + w, cy))) w++;
  return w;
}

/** 屋内と砦の物。祭壇と門は、何マスかのかたまりに 1 つ */
function builtStands(stage: StageDef, cx: number, cy: number): Stand[] {
  const terrain = terrainAt(stage, cx, cy);
  if (terrain === 'pillar' || terrain === 'candelabra') return [rooted(terrain, cx, cy)];
  if (terrain === 'tower-front') return [rooted('tower', cx, cy)];
  if (terrain === 'throne-hall') return [rooted('throne', cx, cy)];
  if (terrain === 'gate-door-l') {
    const w = 1 + runEast(stage, cx + 1, cy, (t) => t === 'gate-door' || t === 'gate-door-r');
    return [rooted('gate', cx, cy, w)];
  }
  if (terrain !== 'altar-front' || (cx > 0 && terrainAt(stage, cx - 1, cy) === 'altar-front')) return [];
  const w = runEast(stage, cx, cy, (t) => t === 'altar-front');
  // 段の上の列（altar-top）のすぐ北に人が立てるなら、後ろの人を隠さない低い台にする
  const low = Array.from({ length: w }, (_, i) => canStand(stage, cx + i, cy - 2)).some(Boolean);
  return [rooted(low ? 'altar_low' : 'altar_high', cx, cy, w)];
}

/** 奥の壁の旗。付け柱の間に左右対称に 2 つ掛ける */
function bannerStands(stage: StageDef): Stand[] {
  return backWalls(stage).flatMap(({ from, to, top }) => {
    // 左は、付け柱 from+5 と from+9 の真ん中どうしの間
    const left = (from + 7) * 16 + 8;
    const bottom = (top + 3) * 16;
    return [left, (from + to + 1) * 16 - left].map((x) => ({ art: 'stand-banner', x, bottom, foot: bottom - 2 }));
  });
}

/** ステージに立つ物。足もとの小さい順（奥から） */
export function standsOf(stage: StageDef): Stand[] {
  const out: Stand[] = bannerStands(stage);
  stage.mapRows.forEach((row, cy) => {
    for (let cx = 0; cx < row.length; cx++) {
      const terrain = terrainAt(stage, cx, cy);
      if (terrain === 'tree') out.push(...treeStands(stage, cx, cy));
      if (terrain === 'rock') out.push(...rockStands(stage, cx, cy));
      out.push(...builtStands(stage, cx, cy));
    }
  });
  return out.sort((a, b) => a.foot - b.foot);
}
