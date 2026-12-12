import { describe, expect, it } from 'vitest';
import {
  BELOW_BAND, SECONDS_BAND, TIMEOUT_BAND, WIN_BAND,
  formatStageTable, stageVerdict, summarizeStage, trialStage,
} from './balance-measure';
import type { StageStat, StageTrial } from './balance-measure';
import { testRegistry } from './testing';

const reg = testRegistry();
const stage = (id: string) => reg.stages.find((s) => s.id === id)!;

const trial = (over: Partial<StageTrial>): StageTrial => ({
  stageId: 'stage2', seed: 1, result: 'victory', seconds: 200, deployed: 8, survivors: 5, below: 'victory', ...over,
});

const OK: StageStat = {
  stageId: 'stage2', name: 'テスト', expectedLevel: 3, trials: 10, winRate: 90, belowRate: 50,
  medianSeconds: 240, timeoutRate: 0, avgSurvivors: 5, avgDeployed: 8,
};

describe('summarizeStage', () => {
  it('勝率・時間切れの率・勝った回だけの秒の中央値・想定−2 の勝率', () => {
    const s = summarizeStage(stage('stage2'), [
      trial({ result: 'victory', seconds: 200, survivors: 6, below: 'victory' }),
      trial({ result: 'victory', seconds: 250, survivors: 4, below: 'defeat' }),
      trial({ result: 'defeat', seconds: 30, survivors: 0, below: 'defeat' }),
      trial({ result: 'timeout', seconds: 900, survivors: 3, below: 'timeout' }),
    ]);
    expect(s).toMatchObject({
      stageId: 'stage2', expectedLevel: stage('stage2').expectedLevel, trials: 4, winRate: 50, belowRate: 25,
      medianSeconds: 225, timeoutRate: 25, avgSurvivors: 5, avgDeployed: 8,
    });
  });

  it('想定−2 を測っていない（below が全部 null）なら belowRate は null', () => {
    const s = summarizeStage(stage('stage1'), [trial({ below: null }), trial({ below: null })]);
    expect(s.belowRate).toBeNull();
  });

  it('勝った回が無ければ秒の中央値と生き残りは 0', () => {
    const s = summarizeStage(stage('stage2'), [trial({ result: 'defeat', below: 'defeat' })]);
    expect(s.winRate).toBe(0);
    expect(s.medianSeconds).toBe(0);
    expect(s.avgSurvivors).toBe(0);
  });
});

describe('stageVerdict', () => {
  it('帯の中なら空', () => {
    expect(stageVerdict(OK)).toEqual([]);
  });

  it('帯の端は中、外は項目名が出る（4 つの帯それぞれ）', () => {
    const [wl, wh] = WIN_BAND;
    expect(stageVerdict({ ...OK, winRate: wl })).toEqual([]);
    expect(stageVerdict({ ...OK, winRate: wh })).toEqual([]);
    expect(stageVerdict({ ...OK, winRate: wl - 0.1 })).toEqual(['勝率']);
    const [bl, bh] = BELOW_BAND;
    expect(stageVerdict({ ...OK, belowRate: bl })).toEqual([]);
    expect(stageVerdict({ ...OK, belowRate: bh })).toEqual([]);
    expect(stageVerdict({ ...OK, belowRate: bl - 0.1 })).toEqual(['想定−2']);
    expect(stageVerdict({ ...OK, belowRate: bh + 0.1 })).toEqual(['想定−2']);
    const [sl, sh] = SECONDS_BAND;
    expect(stageVerdict({ ...OK, medianSeconds: sl })).toEqual([]);
    expect(stageVerdict({ ...OK, medianSeconds: sh })).toEqual([]);
    expect(stageVerdict({ ...OK, medianSeconds: sl - 0.1 })).toEqual(['クリアの秒']);
    expect(stageVerdict({ ...OK, medianSeconds: sh + 0.1 })).toEqual(['クリアの秒']);
    const [tl, th] = TIMEOUT_BAND;
    expect(stageVerdict({ ...OK, timeoutRate: tl })).toEqual([]);
    expect(stageVerdict({ ...OK, timeoutRate: th })).toEqual([]);
    expect(stageVerdict({ ...OK, timeoutRate: th + 0.1 })).toEqual(['時間切れ']);
  });

  it('belowRate が null なら想定−2 を見ない', () => {
    expect(stageVerdict({ ...OK, belowRate: null })).toEqual([]);
  });
});

describe('trialStage', () => {
  it('想定レベル 1 のステージは below が null', () => {
    const t = trialStage(reg, stage('stage1'), 1);
    expect(stage('stage1').expectedLevel).toBe(1);
    expect(t.below).toBeNull();
    expect(t).toMatchObject({ stageId: 'stage1', seed: 1 });
    expect(['victory', 'defeat', 'timeout']).toContain(t.result);
    expect(t.deployed).toBe(4);
  });

  it('想定レベルが 3 以上なら想定−2 も測る', () => {
    const t = trialStage(reg, stage('stage2'), 1);
    expect(t.below).not.toBeNull();
  });

  it('同じ引数なら同じ結果', () => {
    expect(trialStage(reg, stage('stage2'), 2)).toEqual(trialStage(reg, stage('stage2'), 2));
  });
});

describe('formatStageTable', () => {
  it('想定−2 を測らない行は「-」、外れた行だけ判定が出る', () => {
    const bad: StageStat = { ...OK, stageId: 'stage1', expectedLevel: 1, winRate: 10, belowRate: null };
    const lines = formatStageTable([OK, bad]).split('\n');
    const good = lines.find((l) => l.includes('stage2'))!;
    const out = lines.find((l) => l.includes('stage1'))!;
    expect(good).not.toContain('帯の外');
    expect(out).toContain('帯の外(勝率)');
    const cells = out.split('|').map((c) => c.trim());
    expect(cells[6]).toBe('-'); // 想定−2(%) の列
    for (const h of ['想定Lv', '勝率(%)', '想定−2(%)', 'クリア(秒)', '時間切れ(%)', '判定']) expect(lines[0]).toContain(h);
  });
});
