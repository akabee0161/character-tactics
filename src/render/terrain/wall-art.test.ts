import { describe, expect, it } from 'vitest';
import { backWalls, wallLayers, wallPart, wallShade } from './wall-art';
import { realStages, stageOf } from './test-stages';
import type { StageDef } from '../../engine/schema/stage';

const stages = realStages();
const byId = (id: string) => stages.find((s) => s.id === id)!;
const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);
const cols = (s: StageDef) => s.mapRows[0]!.length * 2;
const rows = (s: StageDef) => s.mapRows.length * 2;

describe('壁', () => {
  it('上の面と 正面を まわりの マスから 分ける', () => {
    expect(wallPart(byId('stage2'), 6, 1)).toBe('face'); // 北の壁の下半分
    expect(wallPart(byId('stage2'), 0, 1)).toBe('top'); // 左の壁が続く角
    expect(wallPart(byId('stage2'), 6, 45)).toBeNull(); // 木は 壁でない
    expect(wallPart(byId('stage11'), 0, 15)).toBe('top'); // 下に 壁が 続く wall-face
    expect(wallPart(byId('stage11'), 2, 15)).toBe('face');
    expect(wallPart(byId('stage20'), 4, 1)).toBe('face'); // 奥の壁は 1 マス半
    expect(wallPart(byId('stage20'), 4, 44)).toBe('top'); // 南の壁
  });

  it('正面の 高さは 16・32・48px だけ', () => {
    const heights = new Set<number>();
    for (const stage of stages) {
      for (let sx = 0; sx < cols(stage); sx++) {
        let n = 0;
        for (let sy = 0; sy <= rows(stage); sy++) {
          if (sy < rows(stage) && wallPart(stage, sx, sy) === 'face') n++;
          else {
            if (n > 0) heights.add(n);
            n = 0;
          }
        }
      }
    }
    expect([...heights].sort()).toEqual([1, 2, 3]);
  });

  it('奥の壁に 付け柱が 左右 同じ形で 並ぶ', () => {
    const piers = (s: StageDef) => range(0, 32).filter((sx) => wallLayers(s, sx, 2).some((l) => l.art === 'ground-wall_pier_mid'));
    expect(piers(byId('stage18'))).toEqual([2, 7, 11, 20, 24, 29]);
    expect(piers(byId('stage20'))).toEqual([2, 7, 11, 20, 24, 29]);
  });

  it('高さ 48px の 正面は ステージ 18 と 20 の 奥の壁だけ', () => {
    for (const stage of stages) {
      const expected = stage.id === 'stage18' || stage.id === 'stage20' ? [{ from: 2, to: 29, top: 1 }] : [];
      expect(backWalls(stage), stage.id).toEqual(expected);
    }
  });

  it('正面の 左右の端に 縁を 重ねる', () => {
    const s = stageOf(['...', '.#.', '...']);
    expect(wallLayers(s, 2, 3).map((l) => l.art)).toContain('ground-wall_end_w');
    expect(wallLayers(s, 3, 3).map((l) => l.art)).toContain('ground-wall_end_e');
  });

  it('影は 正面の すぐ下と 壁の すぐ東', () => {
    expect(wallShade(byId('stage20'), 2, 4)).toEqual({ n: true, w: true });
    expect(wallShade(byId('stage20'), 10, 10)).toEqual({ n: false, w: false });
    expect(wallShade(byId('stage20'), 0, 4)).toEqual({ n: false, w: false }); // 壁には かけない
  });

  it('legend の 無い ステージに 壁は 無い', () => {
    const s = stageOf(['.#'], null);
    expect(wallPart(s, 2, 0)).toBeNull();
    expect(wallShade(s, 0, 0)).toEqual({ n: false, w: false });
  });
});
