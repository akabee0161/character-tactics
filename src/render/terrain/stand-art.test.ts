import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { canStand, terrainAt } from './field';
import { groundLayers } from './ground-art';
import { groundShades, hasNewArt, standImage, standsOf } from './stand-art';
import type { Stand } from './stand-art';
import { realStages, stageOf } from './test-stages';
import { newArtImages } from '../../engine/schema/terrain';
import type { Terrain } from '../../engine/schema/terrain';

/** PNG の IHDR の幅と高さ */
function pngSize(name: string): { w: number; h: number } {
  const b = readFileSync(join('assets/images', `${name}.png`));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

const stages = realStages();
const cellsOf = (t: Terrain) => stages.flatMap((stage) =>
  stage.mapRows.flatMap((row, cy) => [...row].map((_, cx) => ({ stage, cx, cy }))
    .filter(({ cx }) => terrainAt(stage, cx, cy) === t)));
const inCell = (s: Stand, cx: number, cy: number) => Math.floor(s.x / 32) === cx && Math.floor((s.foot - 1) / 32) === cy;

describe('立っている物', () => {
  it('20 ステージに 木と 岩が ある', () => {
    expect(stages).toHaveLength(20);
    expect(cellsOf('tree').length).toBeGreaterThan(0);
    expect(cellsOf('rock').length).toBeGreaterThan(0);
  });

  it('すぐ北に 人が 立てる木は 低い茂み', () => {
    let checked = 0;
    for (const { stage, cx, cy } of cellsOf('tree')) {
      if (!canStand(stage, cx, cy - 1)) continue;
      const here = standsOf(stage).filter((s) => inCell(s, cx, cy));
      expect(here.length).toBeGreaterThan(0);
      expect(here.every((s) => s.art.startsWith('stand-bush_'))).toBe(true);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('北が ふさがった 木は 1 マスおきに 高い木', () => {
    const stage = stageOf(['TTTT', 'TTTT']);
    const tall = (cx: number, cy: number) => standsOf(stage).filter((s) => inCell(s, cx, cy)).some((s) => s.art.startsWith('stand-tree_'));
    expect([0, 1, 2, 3].map((cx) => tall(cx, 0))).toEqual([true, true, true, true]);
    expect([0, 1, 2, 3].map((cx) => tall(cx, 1))).toEqual([false, true, false, true]);
  });

  it('祭壇と 門の かたまりは、136px の絵に 合う 4 マス幅', () => {
    for (const [first, rest] of [['altar-front', ['altar-front']], ['gate-door-l', ['gate-door', 'gate-door-r']]] as const) {
      let checked = 0;
      for (const { stage, cx, cy } of cellsOf(first)) {
        const inRun = (x: number) => (rest as readonly (string | null)[]).includes(terrainAt(stage, x, cy));
        if (first === 'altar-front' && cx > 0 && terrainAt(stage, cx - 1, cy) === first) continue;
        let w = 1;
        while (cx + w < stage.mapRows[cy]!.length && inRun(cx + w)) w++;
        expect(w, `${stage.id} (${cx},${cy})`).toBe(4);
        checked++;
      }
      expect(checked, first).toBeGreaterThan(0);
    }
  });

  it('村の すぐ南には 高い木を 置かない（村は 訪ねる 目的地）', () => {
    let checked = 0;
    for (const { stage, cx, cy } of [...cellsOf('village'), ...cellsOf('village-gravel')]) {
      const below = standsOf(stage).filter((s) => inCell(s, cx, cy + 1));
      expect(below.filter((s) => s.art.startsWith('stand-tree_')), `${stage.id} (${cx},${cy})`).toEqual([]);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('通れない 木と 岩の マスには 必ず 物が ある', () => {
    for (const { stage, cx, cy } of [...cellsOf('tree'), ...cellsOf('rock')]) {
      expect(standsOf(stage).some((s) => inCell(s, cx, cy))).toBe(true);
    }
  });

  it('離れた 1 マスの 岩は 大きな岩 1 つ', () => {
    const stands = standsOf(stageOf(['...', '.R.', '...']));
    expect(stands).toHaveLength(1);
    expect(stands[0]!.art).toMatch(/^stand-boulder_[012]$/);
  });

  it('まとまった 岩は、大きな岩の マスと、中と小の 岩の マスが 混ざる', () => {
    const cells = cellsOf('rock').filter(({ stage }) => stage.id === 'stage3');
    const kinds = cells.map(({ stage, cx, cy }) => standsOf(stage).filter((s) => inCell(s, cx, cy)).length);
    expect(new Set(kinds)).toEqual(new Set([1, 2]));
  });

  it('選んだ 絵は 全部 assets/images に ある', () => {
    const files = new Set(readdirSync('assets/images'));
    const used = new Set<string>();
    for (const stage of stages) {
      for (const s of standsOf(stage)) used.add(s.art).add(standImage(s, stage.villages.map((v) => v.id)));
      for (let sy = 0; sy < stage.mapRows.length * 2; sy++) {
        for (let sx = 0; sx < stage.mapRows[0]!.length * 2; sx++) {
          for (const l of groundLayers(stage, sx, sy)) used.add(l.art);
        }
      }
    }
    expect(used.size).toBeGreaterThan(20);
    expect([...used].filter((a) => !files.has(`${a}.png`))).toEqual([]);
  });

  it('起動時に 確かめる 絵の一覧に、使う絵が 全部 入っている', () => {
    for (const stage of stages) {
      const terrains = new Set(Object.values(stage.legend ?? {}).flatMap((e) => (e.terrain === null ? [] : [e.terrain])));
      const listed = new Set([...terrains].flatMap(newArtImages));
      const used = standsOf(stage).flatMap((s) => [`${s.art}.png`, `${standImage(s, stage.villages.map((v) => v.id))}.png`]);
      for (let sy = 0; sy < stage.mapRows.length * 2; sy++) {
        for (let sx = 0; sx < stage.mapRows[0]!.length * 2; sx++) used.push(...groundLayers(stage, sx, sy).map((l) => `${l.art}.png`));
      }
      expect([...new Set(used)].filter((a) => !listed.has(a)), stage.id).toEqual([]);
    }
  });

  it('北に 人が 立てる マスの 物は、上へ 16px までしか はみ出さない', () => {
    for (const stage of stages) {
      for (const s of standsOf(stage)) {
        const cx = Math.floor(s.x / 32);
        // 祭壇・門・見張り台は根元を縦に 2 マス使うので、上のマスを基準に見る
        const tall = /^stand-(altar_high|altar_low|gate|tower|tent_0|tent_1|house_w|house_e)$/.test(s.art);
        const cy = Math.floor((s.foot - 1) / 32) - (tall ? 1 : 0);
        if (!canStand(stage, cx, cy - 1)) continue;
        // 家だけは、屋根がつぶれないよう 34px まで
        const over = s.art.startsWith('stand-house_') ? 34 : 16;
        expect(s.bottom - pngSize(s.art).h, `${s.art} (${cx},${cy})`).toBeGreaterThanOrEqual(cy * 32 - over);
      }
    }
  });

  it('幅は 偶数で、位置は 整数', () => {
    for (const stage of stages) {
      for (const s of standsOf(stage)) {
        expect(pngSize(s.art).w % 2).toBe(0);
        expect(Number.isInteger(s.x) && Number.isInteger(s.bottom)).toBe(true);
      }
    }
  });

  it('足もとの 小さい順に 並び、いつも 同じ', () => {
    const stage = stages[0]!;
    const feet = standsOf(stage).map((s) => s.foot);
    expect(feet).toEqual([...feet].sort((a, b) => a - b));
    expect(standsOf(stage)).toEqual(standsOf(stage));
  });

  it('legend の 無い ステージには 何も 立たない', () => {
    expect(standsOf(stageOf(['.#'], null))).toEqual([]);
  });

  const count = (id: string, art: string) => standsOf(stages.find((s) => s.id === id)!).filter((s) => s.art === `stand-${art}`).length;

  it('門・見張り台・祭壇・玉座は、組ごとに 1 つ', () => {
    expect(count('stage9', 'gate')).toBe(1);
    expect(count('stage17', 'gate')).toBe(1);
    expect(count('stage2', 'tower')).toBe(4);
    expect(count('stage10', 'throne')).toBe(1);
  });

  it('水晶の 祭壇は 後ろが 壁の ステージ 20 だけ', () => {
    expect([count('stage20', 'altar_high'), count('stage20', 'altar_low')]).toEqual([1, 0]);
    expect([count('stage6', 'altar_high'), count('stage6', 'altar_low')]).toEqual([0, 1]);
  });

  it('奥の壁の 旗は 左右対称', () => {
    for (const id of ['stage18', 'stage20']) {
      const banners = standsOf(stages.find((s) => s.id === id)!).filter((s) => s.art === 'stand-banner');
      expect(banners.map((s) => s.x).sort((a, b) => a - b)).toEqual([152, 360]);
      expect(banners.map((s) => s.bottom)).toEqual([64, 64]);
    }
  });

  it('柱と 燭台の マスには 必ず 1 つ 立つ', () => {
    for (const t of ['pillar', 'candelabra'] as const) {
      const cells = cellsOf(t);
      expect(cells.length).toBeGreaterThan(0);
      for (const { stage, cx, cy } of cells) {
        expect(standsOf(stage).filter((s) => inCell(s, cx, cy)).map((s) => s.art), `${stage.id} (${cx},${cy})`).toEqual([`stand-${t}`]);
      }
    }
  });

  it('新しい 絵の ある 地形', () => {
    expect((['plain', 'tree', 'rock', 'forest', 'dirt', 'gravel', 'gravel-wet', 'water', 'ford'] as const).every(hasNewArt)).toBe(true);
    expect((['wall-top', 'wall-face', 'gate-door', 'tower-front', 'throne-hall', 'floor-stone', 'pillar', 'candelabra', 'carpet', 'magic-circle', 'altar-top'] as const).every(hasNewArt)).toBe(true);
    expect((['village', 'house-door', 'tent', 'fence-post', 'palisade', 'stone-block', 'campfire', 'lamp'] as const).every(hasNewArt)).toBe(true);
  });

  const byId = (id: string) => stages.find((s) => s.id === id)!;

  it('家は 4×2 マスに 1 つで、戸の 側が 地図と 合う', () => {
    expect([count('stage7', 'house_w'), count('stage7', 'house_e')]).toEqual([1, 0]);
    expect([count('stage13', 'house_w'), count('stage13', 'house_e')]).toEqual([2, 2]);
  });

  it('テントは 2×2 マスに 1 張り', () => {
    const tents = (id: string) => count(id, 'tent_0') + count(id, 'tent_1');
    expect([tents('stage8'), tents('stage16')]).toEqual([7, 8]);
  });

  it('テントと 家の マスは、どの ステージでも 組に 収まる', () => {
    for (const stage of stages) {
      const id = stage.id;
      const cells = (ts: Terrain[]) => ts.flatMap(cellsOf).filter((c) => c.stage.id === id).length;
      expect(cells(['tent']), id).toBe((count(id, 'tent_0') + count(id, 'tent_1')) * 4);
      expect(cells(['house-roof', 'house-wall', 'house-door', 'house-window']), id).toBe((count(id, 'house_w') + count(id, 'house_e')) * 8);
    }
  });

  it('柵は 続く 向きで 絵が 変わる', () => {
    expect([count('stage7', 'fence_v'), count('stage7', 'fence_h')]).toEqual([12, 0]);
    expect([count('stage13', 'fence_v'), count('stage13', 'fence_h')]).toEqual([0, 8]);
  });

  it('外柵・石材・たき火・ランプの マスには 必ず 1 つ 立つ', () => {
    for (const [t, art] of [['palisade', /^stand-palisade_[01]$/], ['stone-block', /^stand-stone_[012]$/], ['campfire', /^stand-campfire$/], ['lamp', /^stand-lamp$/]] as const) {
      const cells = cellsOf(t);
      expect(cells.length).toBeGreaterThan(0);
      for (const { stage, cx, cy } of cells) {
        const here = standsOf(stage).filter((s) => inCell(s, cx, cy) && art.test(s.art));
        expect(here, `${stage.id} ${t} (${cx},${cy})`).toHaveLength(1);
      }
    }
  });

  it('村は 1 つずつ id を 持ち、訪れると 絵が 変わる', () => {
    const withVillages = stages.filter((s) => s.villages.length > 0);
    expect(withVillages).toHaveLength(11);
    for (const stage of withVillages) {
      const ids = standsOf(stage).flatMap((s) => (s.village === undefined ? [] : [s.village]));
      expect(ids.sort(), stage.id).toEqual(stage.villages.map((v) => v.id).sort());
    }
    const v = standsOf(byId('stage13')).find((s) => s.village !== undefined)!;
    expect(standImage(v, [])).toBe('stand-village');
    expect(standImage(v, ['v1'])).toBe('stand-village_visited');
    const tree = standsOf(byId('stage13')).find((s) => s.village === undefined)!;
    expect(standImage(tree, ['v1'])).toBe(tree.art);
  });

  it('横に 続く 柵の 影は 1 つに まとまる', () => {
    expect(groundShades(byId('stage13')).filter((s) => s.w === 128)).toHaveLength(2);
  });

  it('影は 立っている 建物と 野営地の物の 足もと。たき火と 縦に続く 外柵の 途中には 無い', () => {
    expect(groundShades(stageOf(['.'], { '.': { terrain: 'campfire', walkable: false } }))).toEqual([]);
    expect(groundShades(stageOf(['P', 'P'], { P: { terrain: 'palisade', walkable: false } }))).toEqual([{ x: 3, y: 60, w: 32, h: 8 }]);
  });
});
