// テストだけが使う: 小さな地図と、本物の 20 ステージ
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { validateStageDef } from '../../engine/schema/stage';
import type { StageDef } from '../../engine/schema/stage';
import type { Legend } from '../../engine/schema/stage-map';

const LEGEND: Legend = {
  '.': { terrain: 'plain', walkable: true },
  r: { terrain: 'dirt', walkable: true },
  p: { terrain: 'gravel', walkable: true },
  P: { terrain: 'gravel-wet', walkable: true },
  w: { terrain: 'water', walkable: false },
  s: { terrain: 'ford', walkable: true },
  F: { terrain: 'forest', walkable: true, speed: 0.5 },
  T: { terrain: 'tree', walkable: false },
  R: { terrain: 'rock', walkable: false },
  V: { terrain: 'village', walkable: false },
  '#': { terrain: 'wall-top', walkable: false },
};

/** 地図の文字だけを持つステージ。描画の規則は mapRows と legend しか見ない */
export function stageOf(mapRows: string[], legend: Legend | null = LEGEND): StageDef {
  return { mapRows, legend: legend ?? undefined, cell: 32 } as unknown as StageDef;
}

export function realStages(): StageDef[] {
  return readdirSync('assets/stages')
    .filter((n) => n.endsWith('.json'))
    .map((n) => {
      const file = join('assets/stages', n);
      const r = validateStageDef(file, JSON.parse(readFileSync(file, 'utf8')));
      if (!r.ok) throw new Error(`${file} の けんしょうに しっぱい`);
      return r.value;
    });
}
