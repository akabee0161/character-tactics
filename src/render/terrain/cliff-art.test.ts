import { describe, expect, it } from 'vitest';
import { cliffLayers, cliffPart } from './cliff-art';
import { groundLayers } from './ground-art';
import { wallShade } from './wall-art';
import { realStages } from './test-stages';

const stage5 = realStages().find((s) => s.id === 'stage5')!;
const range = (to: number) => Array.from({ length: to }, (_, i) => i);
const cols = stage5.mapRows[0]!.length * 2;
const rows = stage5.mapRows.length * 2;

describe('崖', () => {
  it('崖を 上の面と 切り立った面に 分ける', () => {
    expect(cliffPart(stage5, 4, 0)).toBe('top'); // いちばん北の行の上半分
    expect(cliffPart(stage5, 4, 1)).toBe('face'); // 下半分だけ 16px
    expect(cliffPart(stage5, 4, 17)).toBe('top'); // 帯の 1 行目（マス (2,8)）
    expect([18, 19].map((sy) => cliffPart(stage5, 4, sy))).toEqual(['face', 'face']); // 2 行目は 32px
    expect(cliffPart(stage5, 0, 19)).toBe('top'); // 左の外の崖は 続いている
    expect(cliffPart(stage5, 4, 45)).toBe('top'); // 南の崖
    expect(cliffPart(stage5, 4, 4)).toBeNull(); // 砂利
  });

  it('面の 高さは 16px か 32px', () => {
    const heights = new Set<number>();
    for (const sx of range(cols)) {
      let n = 0;
      for (const sy of range(rows + 1)) {
        if (sy < rows && cliffPart(stage5, sx, sy) === 'face') n++;
        else {
          if (n > 0) heights.add(n);
          n = 0;
        }
      }
    }
    expect([...heights].sort()).toEqual([1, 2]);
  });

  it('面は 高さに 合う 段の 絵を 敷く', () => {
    expect(cliffLayers(stage5, 4, 1)[0]!.art).toMatch(/^ground-cliff_low_[0-2]$/);
    expect(cliffLayers(stage5, 4, 18)[0]!.art).toMatch(/^ground-cliff_high_[0-2]$/);
    expect(cliffLayers(stage5, 4, 19)[0]!.art).toMatch(/^ground-cliff_base_[0-2]$/);
    expect(cliffLayers(stage5, 13, 18).map((l) => l.art)).toContain('ground-cliff_end_e');
    expect(cliffLayers(stage5, 20, 18).map((l) => l.art)).toContain('ground-cliff_end_w');
  });

  it('上の面は 砂利の 上に 重ね、地面の 絵として 出る', () => {
    const layers = groundLayers(stage5, 0, 19);
    expect(layers).toEqual(cliffLayers(stage5, 0, 19));
    expect(layers[0]!.art).toMatch(/^ground-gravel_[0-3]$/);
    expect(cliffLayers(stage5, 4, 4)).toEqual([]);
  });

  it('面の 上の ふちは 作らない', () => {
    for (const sx of range(cols)) {
      for (const sy of range(rows - 1)) {
        if (cliffPart(stage5, sx, sy) !== 'top' || cliffPart(stage5, sx, sy + 1) !== 'face') continue;
        const south = cliffLayers(stage5, sx, sy)
          .filter((l) => (l.quarter === 'sw' || l.quarter === 'se') && /cliff_top_(h|outer|inner)$/.test(l.art));
        expect(south, `${sx},${sy}`).toEqual([]);
      }
    }
  });

  it('崖の すぐ下と すぐ東に 影が 付く', () => {
    expect(wallShade(stage5, 2, 2)).toEqual({ n: true, w: true, corner: false });
    expect(wallShade(stage5, 0, 4)).toEqual({ n: false, w: false, corner: false }); // 崖には かけない
  });
});
