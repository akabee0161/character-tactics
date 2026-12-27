import type { StageDef } from '../engine/schema/stage';
import type { WaveDef } from '../engine/schema/stage-rules';
import { SPAWN_CLEAR_DIST, WAVE_WARN_SECONDS } from './constants';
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

/** 波の警告の印 1 つ（出る敵・出る場所・出るまでの残り秒） */
export type WaveWarning = { defId: string; pos: Vec2; secondsLeft: number };

/**
 * いま警告を出す波の、全部の敵の出る場所。まだ出ていない波（spawned 以降）で、
 * at − warn <= time < at のもの。波が出た後・at に達した後は返さない
 */
export function upcomingWarnings(
  stage: StageDef, spawned: number, time: number, warn: number = WAVE_WARN_SECONDS,
): WaveWarning[] {
  const out: WaveWarning[] = [];
  for (let i = spawned; i < stage.waves.length; i++) {
    const wave = stage.waves[i]!;
    if (time >= wave.at) continue;
    if (time < wave.at - warn) break; // 波は at の昇順。これ以降はまだ先
    for (const e of wave.enemies) out.push({ defId: e.defId, pos: { ...e.pos }, secondsLeft: wave.at - time });
  }
  return out;
}
