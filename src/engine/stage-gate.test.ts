import { describe, expect, it } from 'vitest';
import { testRegistry } from '../core/testing';

const CASTLE_ROWS = [
  '################',
  '#WWTWWQQQQWWTWW#',
  '#wwtwwQQQQwwtww#',
  '#wwwwwlmmrwwwww#',
];

const stageOf = (id: string) => testRegistry().stages.find((s) => s.id === id)!;

describe('門が城の入り口になっているステージ', () => {
  for (const id of ['stage9', 'stage17']) {
    it(`${id}: 上の 4 行は、左右の端まで続く城壁と 2 本の塔`, () => {
      const stage = stageOf(id);
      expect(stage.mapRows.slice(0, 4)).toEqual(CASTLE_ROWS);
      expect(stage.legend!.T).toMatchObject({ terrain: 'tower-top', walkable: false });
      expect(stage.legend!.t).toMatchObject({ terrain: 'tower-front', walkable: false });
    });
  }
});
