// 黒い霧の守りが残ったザルバを、ボットで測る遅いテスト。`npm test` は流さず、`npm run test:full` と本番反映の CI が流す。
import { describe, expect, it } from 'vitest';
import { runBattle } from './bot';
import { expectedSave, randomSortie } from './party';
import { testRegistry } from '../core/testing';

const reg = testRegistry();
const stage = reg.stages.find((s) => s.id === 'stage20')!;

describe('ザルバ用のアイテムが 2 つしか無いステージ 20', () => {
  it('想定レベルの勝率は 5% 以下。時間切れにならず決着する', () => {
    const results = Array.from({ length: 20 }, (_, i) => {
      const save = expectedSave(reg, stage, stage.expectedLevel, i + 1);
      save.items = save.items.filter((id) => id !== 'stone');
      expect(save.items).toHaveLength(5);
      return runBattle(reg, stage, save, (i + 1) * 100, randomSortie(reg, stage, save.members, i + 1)).result;
    });
    expect(results.filter((r) => r === 'victory').length).toBeLessThanOrEqual(1);
    expect(results).not.toContain('timeout');
  }, 120_000);
});
