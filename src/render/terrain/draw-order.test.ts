import { describe, expect, it } from 'vitest';
import type { Unit } from '../../core/types';
import { drawOrder } from './draw-order';
import type { Drawn } from './draw-order';
import type { Stand } from './stand-art';

const stand = (foot: number): Stand => ({ art: 'stand-tree_0', x: 16, bottom: foot + 2, foot });
const u = (uid: string, footY: number, more: Partial<Unit> = {}) => ({ unit: { uid, flying: false, ...more } as Unit, footY });
const ids = (order: Drawn[]) => order.map((d) => (d.kind === 'stand' ? 'stand' : d.unit.uid));

describe('奥から描く順', () => {
  it('足もとが 奥の物から 描く', () => {
    expect(ids(drawOrder([stand(64)], [u('a', 80), u('b', 40)]))).toEqual(['b', 'stand', 'a']);
  });

  it('足もとが 同じなら 物が 先', () => {
    expect(ids(drawOrder([stand(64)], [u('a', 64)]))).toEqual(['stand', 'a']);
  });

  it('飛ぶユニットは 木の上に いても 最後', () => {
    expect(ids(drawOrder([stand(64)], [u('piko', 40, { flying: true }), u('a', 80)]))).toEqual(['stand', 'a', 'piko']);
  });

  it('ユニットどうしの 足もとが 同じなら 元の 並び順', () => {
    expect(ids(drawOrder([], [u('a', 64), u('b', 64)]))).toEqual(['a', 'b']);
  });
});
