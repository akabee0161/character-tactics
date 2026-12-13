import { describe, expect, it } from 'vitest';
import { dueWaves } from './spawns';
import type { WaveDef } from '../engine/schema';

const wave = (at: number): WaveDef => ({ at, enemies: [{ defId: 'narazumono', pos: { x: 0, y: 0 } }] });

describe('dueWaves', () => {
  const waves = [wave(5), wave(10)];

  it('at より前は出さない', () => {
    expect(dueWaves(waves, 0, 4.99)).toEqual([]);
  });

  it('at ちょうどで出す', () => {
    expect(dueWaves(waves, 0, 5)).toEqual([0]);
  });

  it('時刻が飛んでいたら、出ていない波を昇順にすべて返す', () => {
    expect(dueWaves(waves, 0, 12)).toEqual([0, 1]);
  });

  it('出し終えた波は返さない', () => {
    expect(dueWaves(waves, 1, 12)).toEqual([1]);
    expect(dueWaves(waves, 2, 99)).toEqual([]);
  });

  it('波が無ければ空', () => {
    expect(dueWaves([], 0, 9999)).toEqual([]);
  });
});
