import { describe, expect, it } from 'vitest';
import { groundLayers } from './ground-art';
import { terrainAt } from './field';
import { realStages, stageOf } from './test-stages';
import type { StageDef } from '../../engine/schema/stage';

const stages = realStages();
const byId = (id: string) => stages.find((s) => s.id === id)!;
const arts = (s: StageDef, sx: number, sy: number) => groundLayers(s, sx, sy).map((l) => l.art);
const subs = (s: StageDef) => Array.from({ length: s.mapRows.length * 2 }, (_, sy) =>
  Array.from({ length: s.mapRows[0]!.length * 2 }, (_, sx) => ({ sx, sy, terrain: terrainAt(s, sx >> 1, sy >> 1) }))).flat();

describe('床', () => {
  it('じゅうたんは 幅 1 マスなら 小さい ひし形、2 マスなら 大きい ひし形', () => {
    for (const [id, has, not] of [['stage10', 'small', 'big'], ['stage20', 'big', 'small']] as const) {
      const all = subs(byId(id)).filter((c) => c.terrain === 'carpet').flatMap((c) => arts(byId(id), c.sx, c.sy));
      expect(all.filter((a) => a.startsWith(`ground-carpet_${has}_`)).length).toBeGreaterThan(8);
      expect(all.filter((a) => a.startsWith(`ground-carpet_${not}_`))).toEqual([]);
    }
  });

  it('じゅうたんの 南の端に 房が 付く', () => {
    for (const id of ['stage10', 'stage20']) {
      const s = byId(id);
      let ends = 0;
      for (const c of subs(s)) {
        if (c.terrain !== 'carpet') continue;
        const south = terrainAt(s, c.sx >> 1, (c.sy + 1) >> 1) !== 'carpet';
        expect(arts(s, c.sx, c.sy).some((a) => a.startsWith('ground-carpet_end_')), `${id} (${c.sx},${c.sy})`).toBe(south);
        if (south) ends++;
      }
      expect(ends).toBeGreaterThan(0);
    }
  });

  it('石橋の 下の水に 側面が 付き、岸は 付かない', () => {
    const s = byId('stage15');
    expect(arts(s, 2, 10)).toContain('ground-bridge_side'); // マス (1,5) は水、(1,4) は床
    const water = subs(s).filter((c) => c.terrain === 'water');
    expect(water.length).toBeGreaterThan(0);
    expect(water.flatMap((c) => arts(s, c.sx, c.sy)).filter((a) => a.includes('shore_'))).toEqual([]);
  });

  it('床の石の 目地は 24px 以上 離れる', () => {
    const s = byId('stage20');
    for (let sy = 8; sy < 20; sy++) {
      const at: number[] = [];
      for (let sx = 2; sx < 30; sx++) {
        for (const a of arts(s, sx, sy)) if (a.startsWith('ground-floor_joint_')) at.push(sx * 16 + Number(a.slice(-1)));
      }
      expect(at.length).toBeGreaterThan(8);
      for (let i = 1; i < at.length; i++) {
        expect(at[i]! - at[i - 1]!).toBeGreaterThanOrEqual(24);
        expect(at[i]! - at[i - 1]!).toBeLessThanOrEqual(40);
      }
    }
  });

  it('石の 境が 小マスの 真ん中なら、左右の 半分を 別に 描く', () => {
    const s = byId('stage20');
    const mid = subs(s).map((c) => groundLayers(s, c.sx, c.sy)).filter((l) => l.some((x) => x.art === 'ground-floor_joint_8'));
    expect(mid.length).toBeGreaterThan(10);
    for (const l of mid) expect(l.slice(0, 2).map((x) => x.half)).toEqual(['w', 'e']);
  });

  it('床が 水・土・草に 接する 角に 縁石を 重ねる', () => {
    const s = stageOf(['fr', 'w.'], {
      f: { terrain: 'floor-stone', walkable: true }, r: { terrain: 'dirt', walkable: true },
      w: { terrain: 'water', walkable: false }, '.': { terrain: 'plain', walkable: true },
    });
    expect(groundLayers(s, 1, 0)).toContainEqual({ art: 'ground-floor_edge_v', quarter: 'ne' });
    expect(groundLayers(s, 0, 1)).toContainEqual({ art: 'ground-floor_edge_h', quarter: 'sw' });
  });

  it('飾りは floor-stone の 小マスの 一部だけに 置く', () => {
    const s = stageOf(Array.from({ length: 30 }, () => 'f'.repeat(30)), { f: { terrain: 'floor-stone', walkable: true } });
    const n = subs(s).filter((c) => arts(s, c.sx, c.sy).some((a) => a.startsWith('ground-deco_floor_'))).length / 3600;
    expect(n).toBeGreaterThan(0.02);
    expect(n).toBeLessThan(0.09);
  });

  it('飾りは 4 種とも 出て、1 種に かたよらない', () => {
    const s = stageOf(Array.from({ length: 30 }, () => 'f'.repeat(30)), { f: { terrain: 'floor-stone', walkable: true } });
    const found = subs(s).flatMap((c) => arts(s, c.sx, c.sy)).filter((a) => a.startsWith('ground-deco_floor_'));
    for (let i = 0; i < 4; i++) {
      const n = found.filter((a) => a === `ground-deco_floor_${i}`).length;
      expect(n, `deco_floor_${i}`).toBeGreaterThan(found.length / 8);
      expect(n, `deco_floor_${i}`).toBeLessThan(found.length / 2);
    }
  });

  it('魔法陣は 床の上に 線の絵を 4 枚', () => {
    const s = stageOf(['M'], { M: { terrain: 'magic-circle', walkable: true } });
    expect([[0, 0], [1, 0], [0, 1], [1, 1]].map(([sx, sy]) => arts(s, sx!, sy!).at(-1))).toEqual(
      ['nw', 'ne', 'sw', 'se'].map((q) => `ground-magic_ring_${q}`));
  });

  it('legend の 無い ステージは 空', () => {
    expect(groundLayers(stageOf(['.#'], null), 0, 0)).toEqual([]);
  });
});
