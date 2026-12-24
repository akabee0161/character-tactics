import { describe, expect, it } from 'vitest';
import { initialSortie } from './sortie';
import { testRegistry } from './testing';

const reg = testRegistry();
const stage = reg.stages.find((s) => s.id === 'stage19')!;

// 塔の 階段は、飛ぶ仲間が 折り返しの壁を 越えて、敵を 残したまま ゴールに 着けてしまう
// （移動だけで 7.5 秒。ゴールを 敵で 囲んでも 急降下で 飛び越える）。そのため 出撃させない
describe('塔の 階段には、飛ぶ仲間は 出撃できない', () => {
  const flyers = [...reg.units.values()].filter((u) => u.flying).map((u) => u.id);

  it('飛ぶ仲間は 全員 barred に 入っている', () => {
    expect(flyers.length).toBeGreaterThan(0);
    for (const id of flyers) expect(stage.barred, id).toContain(id);
  });

  it('前の 出撃に 飛ぶ仲間が いても、出撃に 入らない', () => {
    const members = [...reg.units.keys()].filter((id) => !stage.roster.includes(id));
    const got = initialSortie(reg, stage, members, flyers);
    for (const id of flyers) expect(got).not.toContain(id);
  });
});
