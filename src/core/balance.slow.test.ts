// ボットで通しを最後まで遊ばせる遅いテスト（1〜2 ステージに絞る）。`npm test` は流さず、`npm run test:full` と本番反映の CI が流す。
import { describe, expect, it } from 'vitest';
import { MAX_ATTEMPTS, REPLAY_CAP, playThrough } from './balance-measure';
import { testRegistry } from './testing';

const reg = testRegistry();
const stages = reg.stages.slice(0, 2);

describe('playThrough', () => {
  it('ステージ順に進み、打ち切りは最後の1つだけ', () => {
    const runs = playThrough(reg, 1, stages);
    expect(runs[0]!.stageId).toBe(stages[0]!.id);
    expect(runs.length).toBeLessThanOrEqual(stages.length);
    for (const r of runs) {
      expect(r.attempts).toBeGreaterThanOrEqual(1);
      expect(r.attempts).toBeLessThanOrEqual(MAX_ATTEMPTS);
    }
    expect(runs.filter((r) => !r.cleared).length).toBeLessThanOrEqual(1);
    const bad = runs.findIndex((r) => !r.cleared);
    if (bad >= 0) expect(bad).toBe(runs.length - 1);
  }, 120_000);

  it('同じシードなら同じ結果になる', () => {
    expect(playThrough(reg, 3, stages)).toEqual(playThrough(reg, 3, stages));
  }, 120_000);

  it('ステージ 1 の遊び直しは測らず、ステージ 2 は回数が入る', () => {
    const runs = playThrough(reg, 1, stages);
    expect(runs[0]!.replays).toBeNull();
    expect(runs[0]!.avgLevelOnArrival).toBe(1);
    expect(Object.values(runs[0]!.levelsOnArrival).every((lv) => lv === 1)).toBe(true);
    expect(Object.keys(runs[0]!.levelsOnArrival).length).toBeGreaterThan(0);
    const second = runs[1];
    if (runs[0]!.cleared) expect(second).toBeDefined(); // ステージ 1 に勝ったなら、ステージ 2 に進んでいる
    if (second) {
      expect(second.replays).toBeGreaterThanOrEqual(0);
      expect(second.replays).toBeLessThanOrEqual(REPLAY_CAP + 1);
      expect(second.avgLevelOnArrival).toBeGreaterThan(1);
    }
  }, 120_000);
});
