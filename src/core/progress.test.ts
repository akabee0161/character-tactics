import { describe, expect, it } from 'vitest';
import { applyXp, xpToNext } from './progress';
import { testRegistry } from './testing';
import type { Registry } from '../engine/registry';
import type { GrowthDef } from '../engine/schema/data-files';
import type { StageDef } from '../engine/schema/stage';

describe('xpToNext', () => {
  it('レベル × xpPerLevel', () => {
    expect(xpToNext(1, 12)).toBe(12);
    expect(xpToNext(4, 12)).toBe(48);
  });
});

describe('applyXp', () => {
  // 実際の assets/growth.json の値には依存しない（xpPerLevel はステージ数に合わせて変わりうる）
  const growth = (): GrowthDef => ({
    maxLevel: 30,
    xpPerLevel: 12,
    enemyLevelXp: 2,
    hitXp: 1,
    damagedXp: 1,
    healXp: 1,
    assistRatio: 0.5,
    clearXp: 10,
    hpScale: 1,
  });

  it('applyXp は bonus を残す', () => {
    const bonus = { maxHp: 3, power: 1, guard: 2, speed: 0, resist: 0 };
    expect(applyXp({ level: 1, xp: 0, bonus }, 100, growth()).bonus).toEqual(bonus);
    expect(applyXp({ level: 12, xp: 0, bonus }, 100, growth()).bonus).toEqual(bonus);
  });

  it('必要量に届けばレベルが上がる', () => {
    expect(applyXp({ level: 1, xp: 0 }, 12, growth())).toEqual({ level: 2, xp: 0 });
  });

  it('余りは次のレベルに繰り越す', () => {
    expect(applyXp({ level: 1, xp: 0 }, 15, growth())).toEqual({ level: 2, xp: 3 });
  });

  it('一度に複数レベル上がる', () => {
    // Lv2 まで 12、Lv3 まで 24
    expect(applyXp({ level: 1, xp: 0 }, 36, growth()).level).toBe(3);
  });

  it('レベル 30 で止まり、経験値は 0（上限を越える経験値を入れても）', () => {
    const g = growth();
    expect(g.maxLevel).toBe(30);
    expect(applyXp({ level: 29, xp: 0 }, 999_999, g)).toEqual({ level: 30, xp: 0 });
  });

  it('実アセットの上限は 60。上限が 30 のころに Lv30・経験値 0 で止まったセーブも、経験値を得ると 31 へ上がる', () => {
    const g = testRegistry().growth;
    expect(g.maxLevel).toBe(60);
    expect(applyXp({ level: 30, xp: 0 }, xpToNext(30, g.xpPerLevel), g).level).toBe(31);
  });

  it('上限に達したら増えない', () => {
    const g = growth();
    expect(applyXp({ level: g.maxLevel, xp: 0 }, 999, g)).toEqual({ level: g.maxLevel, xp: 0 });
  });

  it('元のオブジェクトを書き換えない', () => {
    const p = { level: 1, xp: 0 };
    applyXp(p, 50, growth());
    expect(p).toEqual({ level: 1, xp: 0 });
  });
});

describe('10ステージぶんの成長曲線', () => {
  /**
   * 1ステージで仲間ひとりが受け取る経験値の下限。
   * 撃破ぶんを4人で均等に割り、クリアボーナスを足しただけの見積り。
   * 命中とアシストのぶんは数えていないので、実際はこれより多く入る
   */
  function floorXpPerStage(reg: Registry, stage: StageDef): number {
    const rewardOf = (defId: string): number => reg.enemies.get(defId)?.xpReward ?? 0;
    let total = 0;
    for (const e of stage.enemies) total += rewardOf(e.defId);
    for (const w of stage.waves) for (const e of w.enemies) total += rewardOf(e.defId);
    return reg.growth.clearXp + total / 4;
  }

  /** Lv1 から maxLevel に届くまでに要る経験値の合計 */
  function xpToMaxLevel(growth: GrowthDef): number {
    let sum = 0;
    for (let lv = 1; lv < growth.maxLevel; lv++) sum += xpToNext(lv, growth.xpPerLevel);
    return sum;
  }

  // 見積りは撃破報酬の山分けとクリアボーナスだけ（命中・アシスト・敵のレベルの加算は入らない）。実際に入る量は
  // これより多いので、ここで確かめるのは「見積りの下限が上限までの合計を超えない」こと。通しの実際のレベルは
  // `npm run balance` の平均Lv（stage10 で 15〜18）で見る
  it('撃破報酬とクリアボーナスだけの下限の見積りでは、全ステージを通しても 上限レベルまでの合計に届かない', () => {
    const reg = testRegistry();
    const total = reg.stages.reduce((sum, s) => sum + floorXpPerStage(reg, s), 0);
    expect(total).toBeLessThan(xpToMaxLevel(reg.growth));
  });

  it('前半5ステージでは まだ上限に届かない', () => {
    const reg = testRegistry();
    const half = reg.stages.slice(0, 5).reduce((sum, s) => sum + floorXpPerStage(reg, s), 0);
    expect(half).toBeLessThan(xpToMaxLevel(reg.growth) * 0.6);
  });
});
