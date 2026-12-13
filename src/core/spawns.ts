import type { WaveDef } from '../engine/schema';
import { SPAWN_CLEAR_DIST } from './constants';
import { cellCenter, cellIndexAt, distance } from './field';
import type { BattleState, Vec2 } from './types';

/**
 * いま出す波の添字を昇順で返す。spawned は出し終えた波の数（waves の先頭から数える）。
 * 時刻が飛んでいて複数の波が同時に出る時刻になっていたら、まとめて返す
 */
export function dueWaves(waves: WaveDef[], spawned: number, time: number): number[] {
  const out: number[] = [];
  for (let i = spawned; i < waves.length; i++) {
    if (waves[i]!.at > time) break;
    out.push(i);
  }
  return out;
}

/** まだ出ていない波の敵の数の合計 */
export function wavesLeft(state: BattleState): number {
  let n = 0;
  for (let i = state.wavesSpawned; i < state.stage.waves.length; i++) n += state.stage.waves[i]!.enemies.length;
  return n;
}

/**
 * 波の敵を出す場所。生きているユニットが SPAWN_CLEAR_DIST 以内にいたら、
 * pos のマスから歩いてたどれるマスのうち、どのユニットからも離れていて pos に最も近い中心へずらす。
 * 見つからなければ pos のまま
 */
export function spawnPos(state: BattleState, pos: Vec2): Vec2 {
  const alive = state.units.filter((u) => !u.retired && u.hp > 0);
  const isClear = (p: Vec2): boolean => alive.every((u) => distance(u.pos, p) > SPAWN_CLEAR_DIST);
  if (isClear(pos)) return pos;

  const grid = state.grid;
  const start = cellIndexAt(grid, pos);
  if (start < 0) return pos;
  const seen = new Set<number>([start]);
  const queue = [start];
  let best: Vec2 | null = null;
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head]!;
    const center = cellCenter(grid, i);
    if (isClear(center) && (best === null || distance(center, pos) < distance(best, pos))) best = center;
    const cx = i % grid.cols;
    const cy = Math.floor(i / grid.cols);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= grid.cols || ny >= grid.rows) continue;
      const n = ny * grid.cols + nx;
      if (seen.has(n) || grid.walkable[n] !== true) continue;
      seen.add(n);
      queue.push(n);
    }
  }
  return best ?? pos;
}
