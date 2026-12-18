import { describe, expect, it } from 'vitest';
import { comparePixels } from './shot-compare';
import type { Rgba } from '../engine/png-node';

function img(width: number, height: number, fill = 0): Rgba {
  return { width, height, data: new Uint8Array(width * height * 4).fill(fill) };
}

describe('comparePixels', () => {
  it('同じ画素なら差は 0', () => {
    expect(comparePixels(img(3, 2), img(3, 2))).toEqual({ sameSize: true, diffPixels: 0 });
  });
  it('1 画素だけ違えば差は 1', () => {
    const b = img(3, 2);
    b.data[4 * 4 + 1] = 9;
    expect(comparePixels(img(3, 2), b)).toEqual({ sameSize: true, diffPixels: 1 });
  });
  it('1 画素の中で複数の色が違っても 1 と数える', () => {
    const b = img(3, 2);
    b.data[0] = 1;
    b.data[3] = 7;
    expect(comparePixels(img(3, 2), b).diffPixels).toBe(1);
  });
  it('幅が違えば大きさが違うと答える', () => {
    expect(comparePixels(img(3, 2), img(4, 2)).sameSize).toBe(false);
  });
});
