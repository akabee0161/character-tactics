import type { WaveDef } from '../engine/schema';
import type { BattleState } from './types';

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
