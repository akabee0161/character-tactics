import { describe, expect, it } from 'vitest';
import { backWalls, wallLayers, wallPart, wallShade, wallTops } from './wall-art';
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

  it('正面の 高さは 16・32・48px。64px は 城の入り口の ステージ 9 と 17 だけ', () => {
    const heights = new Set<number>();
    const tall = new Set<string>();
    for (const stage of stages) {
      for (let sx = 0; sx < cols(stage); sx++) {
        let n = 0;
        for (let sy = 0; sy <= rows(stage); sy++) {
          if (sy < rows(stage) && wallPart(stage, sx, sy) === 'face') n++;
          else {
            if (n > 0) heights.add(n);
            if (n === 4) tall.add(stage.id);
            n = 0;
          }
        }
      }
    }
    expect([...heights].sort()).toEqual([1, 2, 3, 4]);
    expect([...tall].sort()).toEqual(['stage17', 'stage9']);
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
    expect(wallShade(byId('stage20'), 2, 4)).toEqual({ n: true, w: true, corner: false });
    expect(wallShade(byId('stage20'), 10, 10)).toEqual({ n: false, w: false, corner: false });
    expect(wallShade(byId('stage20'), 0, 4)).toEqual({ n: false, w: false, corner: false }); // 壁には かけない
  });

  it('壁の 南東の 角の 先の 小マスは、角の 影', () => {
    const s = stageOf(['...', '.#.', '...']);
    expect(wallShade(s, 4, 4)).toEqual({ n: false, w: false, corner: true });
    expect(wallShade(s, 4, 3).corner).toBe(false); // すぐ東は 西の影
    expect(wallShade(s, 3, 4).corner).toBe(false); // すぐ下は 北の影
    expect(wallShade(s, 2, 4).corner).toBe(false);
  });

  it('正面が 4 小マス以上 続いても 描ける', () => {
    const legend = { t: { terrain: 'wall-top', walkable: false }, f: { terrain: 'wall-face', walkable: false },
      '.': { terrain: 'plain', walkable: true } } as const;
    const s = stageOf(['.t.', '.f.', '.f.', '...'], legend);
    const kinds = range(1, 6).map((sy) => wallLayers(s, 2, sy)[0]!.art.replace(/_\d$/, ''));
    expect(kinds).toEqual(['high', 'mid', 'mid', 'mid', 'base'].map((k) => `ground-wall_${k}`));
  });

  it('上の面で つながる 石は 2 マスまで', () => {
    const s = stageOf(Array.from({ length: 24 }, () => '#'.repeat(24)));
    const group = new Map<string, string>();
    const find = (k: string): string => (group.has(k) ? find(group.get(k)!) : k);
    for (let cy = 0; cy < 24; cy++) {
      for (let cx = 0; cx < 24; cx++) {
        const has = (art: string) => wallLayers(s, cx * 2, cy * 2).some((l) => l.art === art);
        const join = (other: string) => {
          if (find(`${cx},${cy}`) !== find(other)) group.set(find(`${cx},${cy}`), find(other));
        };
        if (cx > 0 && !has('ground-wall_top_joint_v')) join(`${cx - 1},${cy}`);
        if (cy > 0 && !has('ground-wall_top_joint_h')) join(`${cx},${cy - 1}`);
      }
    }
    const sizes = new Map<string, number>();
    for (let cy = 0; cy < 24; cy++) {
      for (let cx = 0; cx < 24; cx++) sizes.set(find(`${cx},${cy}`), (sizes.get(find(`${cx},${cy}`)) ?? 0) + 1);
    }
    expect(Math.max(...sizes.values())).toBe(2);
  });

  it('明かりを 弱める 上の面の 範囲は、つながる 小マスを まとめた 長方形', () => {
    const s = stageOf(['...', '.#.', '...']);
    expect(wallTops(s)).toEqual([{ x: 32, y: 32, w: 32, h: 16 }]);
    expect(wallTops(stageOf(['.#'], null))).toEqual([]);
  });

  it('明かりを 弱める 範囲は、上の面の 小マスを もれなく 重ならずに おおう', () => {
    const s = stageOf(['####', '#..#', '#.##', '####']);
    const rects = wallTops(s);
    for (let sy = 0; sy < 8; sy++) {
      for (let sx = 0; sx < 8; sx++) {
        const over = rects.filter((r) => r.x <= sx * 16 && sx * 16 < r.x + r.w && r.y <= sy * 16 && sy * 16 < r.y + r.h);
        expect(over.length, `${sx},${sy}`).toBe(wallPart(s, sx, sy) === 'top' ? 1 : 0);
      }
    }
    expect(rects.some((r) => r.h > 16)).toBe(true);
  });

  it('legend の 無い ステージに 壁は 無い', () => {
    const s = stageOf(['.#'], null);
    expect(wallPart(s, 2, 0)).toBeNull();
    expect(wallShade(s, 0, 0)).toEqual({ n: false, w: false, corner: false });
  });
});
