import { describe, expect, it } from 'vitest';
import { groundLayers } from './ground-art';
import { stageOf } from './test-stages';

const arts = (l: { art: string }[]) => l.map((x) => x.art);
const has = (l: { art: string }[], part: string) => arts(l).some((a) => a.includes(part));

describe('地面の 重ね方', () => {
  // 真ん中の マスだけ 道。小マス (2,2) は 北と西が 草
  const road = stageOf(['...', '.r.', '...']);

  it('道は 草の側に 草の ふちを 重ねる', () => {
    expect(groundLayers(road, 2, 2)).toContainEqual({ art: 'ground-fringe_grass_outer', quarter: 'nw' });
    expect(arts(groundLayers(road, 2, 2))[0]).toMatch(/^ground-dirt_[0-3]$/);
  });

  it('深い水は 浅瀬の側だけに 水の ふちを 重ねる', () => {
    const river = stageOf(['swwww']);
    const edge = groundLayers(river, 2, 0); // 西が 浅瀬
    expect(arts(edge)[0]).toMatch(/^ground-ford_[01]$/);
    expect(edge).toContainEqual({ art: 'ground-water_v', quarter: 'nw' });
    expect(arts(groundLayers(river, 6, 0))).toHaveLength(2); // まわりが 水なら、下の浅瀬と 水の 2 枚
  });

  it('水は 陸の側に 岸を 重ねる', () => {
    const bank = stageOf(['...', 'www', '...']);
    expect(groundLayers(bank, 2, 2)).toContainEqual({ art: 'ground-shore_mud_fresh_h', quarter: 'nw' });
    expect(has(groundLayers(bank, 2, 3), 'shore')).toBe(true);
  });

  it('地図の端には 岸も ふちも 作らない', () => {
    const allWater = stageOf(['ww', 'ww']);
    for (const [sx, sy] of [[0, 0], [3, 0], [0, 3], [3, 3]] as const) {
      expect(has(groundLayers(allWater, sx, sy), 'shore')).toBe(false);
    }
    expect(has(groundLayers(stageOf(['rr', 'rr']), 0, 0), 'fringe')).toBe(false);
  });

  it('新しい 地面の 無い マスの 隣に ふちを 作らない', () => {
    const wall = stageOf(['#r#']);
    expect(has(groundLayers(wall, 2, 0), 'fringe')).toBe(false);
    expect(has(groundLayers(wall, 0, 0), 'fringe')).toBe(false);
  });

  it('村は 草の 上に 立つので、となりの 道は 草の ふちを 重ねる', () => {
    const village = stageOf(['Vr']);
    expect(groundLayers(village, 2, 0)).toContainEqual({ art: 'ground-fringe_grass_v', quarter: 'nw' });
    expect(arts(groundLayers(village, 0, 0))[0]).toMatch(/^ground-grass_[0-5]$/);
  });

  it('濡れた砂利は、乾いた砂利の側が ふちに なる', () => {
    const beach = stageOf(['p', 'P', 'w']);
    const l = groundLayers(beach, 0, 2);
    expect(arts(l)[0]).toMatch(/^ground-gravel_[0-3]$/);
    expect(l).toContainEqual({ art: 'ground-gravel_wet_h', quarter: 'nw' });
  });

  it('下草は 草の上に 重ねる', () => {
    const wood = stageOf(['...', '.F.', '...']);
    const l = groundLayers(wood, 2, 2);
    expect(arts(l)[0]).toMatch(/^ground-grass_[0-5]$/);
    expect(l).toContainEqual({ art: 'ground-undergrowth_outer', quarter: 'nw' });
  });

  it('飾りは 草と 下草の 小マスの 一部だけに 置く', () => {
    const count = (ch: string) => {
      const s = stageOf(Array.from({ length: 30 }, () => ch.repeat(30)));
      let n = 0;
      for (let sy = 0; sy < 60; sy++) for (let sx = 0; sx < 60; sx++) if (has(groundLayers(s, sx, sy), 'deco')) n++;
      return n / 3600;
    };
    expect(count('.')).toBeGreaterThan(0.06);
    expect(count('.')).toBeLessThan(0.14);
    expect(count('F')).toBeGreaterThan(0.75);
    expect(count('F')).toBeLessThan(0.92);
    expect(count('r')).toBe(0);
  });

  it('明るい草が ある。壁の まわりには 作らない', () => {
    const field = stageOf(Array.from({ length: 16 }, () => '.'.repeat(16)));
    let light = 0;
    for (let sy = 0; sy < 32; sy++) for (let sx = 0; sx < 32; sx++) if (has(groundLayers(field, sx, sy), 'grass_lt')) light++;
    expect(light).toBeGreaterThan(50);
    const walled = stageOf(Array.from({ length: 16 }, () => '#.'.repeat(8) + '#'));
    for (let sy = 0; sy < 32; sy++) for (let sx = 0; sx < 34; sx++) expect(has(groundLayers(walled, sx, sy), 'grass_lt')).toBe(false);
  });

  it('同じマスは いつも 同じ絵', () => {
    expect(groundLayers(road, 3, 1)).toEqual(groundLayers(road, 3, 1));
  });

  it('legend の 無い ステージは 何も 重ねない', () => {
    expect(groundLayers(stageOf(['.#'], null), 0, 0)).toEqual([]);
  });
});
