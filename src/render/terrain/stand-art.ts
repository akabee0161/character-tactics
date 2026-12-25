// マスからはみ出して立つ物（木・茂み・岩）を、地図とマスの番号から選ぶ（純粋な関数）。絵の名前は assets/images/<名前>.png
import type { StageDef } from '../../engine/schema/stage';
import type { Terrain } from '../../engine/schema/terrain';
import { canStand, groundOf, hash, isWall, terrainAt } from './field';

/** x = 絵の真ん中、bottom = 絵の下の端、foot = 並べる順の足もと（どれもマップの px） */
export type Stand = { art: string; x: number; bottom: number; foot: number };

const CELL = 32;
/** 絵の下の端は、根元のマスの下の端よりこれだけ下（影のぶん。forge の types/stand/SPEC.md） */
const BELOW_FOOT = 4;

/** 今の絵の代わりに、新しい地面と物で描ける地形か。false なら今の絵を敷く */
export function hasNewArt(t: Terrain): boolean {
  return groundOf(t) !== null || isWall(t);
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

/** ステージに立つ物。足もとの小さい順（奥から） */
export function standsOf(stage: StageDef): Stand[] {
  const out: Stand[] = [];
  stage.mapRows.forEach((row, cy) => {
    for (let cx = 0; cx < row.length; cx++) {
      const terrain = terrainAt(stage, cx, cy);
      if (terrain === 'tree') out.push(...treeStands(stage, cx, cy));
      if (terrain === 'rock') out.push(...rockStands(stage, cx, cy));
    }
  });
  return out.sort((a, b) => a.foot - b.foot);
}
