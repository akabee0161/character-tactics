import { describe, expect, it } from 'vitest';
import { edgeShape, groundAt, groundOf, hash, canStand, isWall, terrainAt } from './field';
import { TERRAINS } from '../../engine/schema/terrain';
import { stageOf } from './test-stages';

describe('ふちの 形', () => {
  const out = (...cells: string[]) => (dx: number, dy: number) => cells.includes(`${dx},${dy}`);

  it('左上の 角は、北と西と 斜めで 決まる', () => {
    expect(edgeShape('nw', out('0,-1', '-1,0'))).toBe('outer');
    expect(edgeShape('nw', out('0,-1'))).toBe('h');
    expect(edgeShape('nw', out('-1,0'))).toBe('v');
    expect(edgeShape('nw', out('-1,-1'))).toBe('inner');
    expect(edgeShape('nw', out('1,0'))).toBe('open');
  });

  it('右下の 角は、南と東を 見る', () => {
    expect(edgeShape('se', out('0,1', '1,0'))).toBe('outer');
    expect(edgeShape('se', out('1,1'))).toBe('inner');
    expect(edgeShape('se', out('0,-1', '-1,0'))).toBe('open');
  });
});

describe('地面の 種類', () => {
  const stage = stageOf(['.TRF', 'rpPw', 'sV#.']);

  it('木と 岩の 下は 草、深い草の 森は 下草', () => {
    expect([0, 2, 4, 6].map((sx) => groundAt(stage, sx, 0))).toEqual(['grass', 'grass', 'grass', 'undergrowth']);
  });

  it('道・砂利・水は そのまま', () => {
    expect([0, 2, 4, 6].map((sx) => groundAt(stage, sx, 2))).toEqual(['dirt', 'gravel', 'gravel-wet', 'water']);
    expect(groundAt(stage, 0, 4)).toBe('ford');
  });

  it('村の 下は 草。壁は 地面を 持たず null', () => {
    expect(groundAt(stage, 2, 4)).toBe('grass');
    expect(groundAt(stage, 4, 4)).toBeNull();
  });

  it('legend の 無い ステージの 地面は null', () => {
    expect(groundAt(stageOf(['..', '##'], null), 0, 0)).toBeNull();
  });

  it('地図の 外は、端の マスと 同じ', () => {
    expect(terrainAt(stage, -1, -1)).toBe('plain');
    expect(terrainAt(stage, 9, 1)).toBe('water');
    expect(groundAt(stage, -1, 3)).toBe('dirt');
  });

  it('立てる マス かどうか。地図の 外は 立てない', () => {
    expect(canStand(stage, 0, 0)).toBe(true);
    expect(canStand(stage, 1, 0)).toBe(false);
    expect(canStand(stage, 0, -1)).toBe(false);
    expect(canStand(stageOf(['.#'], null), 1, 0)).toBe(false);
  });
});

describe('hash', () => {
  it('同じ 値からは 同じ 数、0 以上の 整数', () => {
    expect(hash(3, 4, 5)).toBe(hash(3, 4, 5));
    expect(hash(-1, -2)).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(hash(-1, -2))).toBe(true);
  });
});

describe('地形の 描き方', () => {
  it('どの 地形も、地面・壁・崖の どれかで 描ける', () => {
    expect(TERRAINS.filter((t) => groundOf(t) === null && !isWall(t) && t !== 'cliff')).toEqual([]);
  });
});
