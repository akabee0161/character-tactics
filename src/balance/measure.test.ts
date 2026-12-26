import { describe, expect, it } from 'vitest';
import {
  SECOND_STAGE_IDS, ARRIVAL_BAND, EMPTY_SHARE_BAND, LONGEST_EMPTY_BAND, STAGE_TARGETS, belowBandOf, fallenBandOf, FALLEN_BAND, BELOW_BAND, PINCH_BAND, REPLAY_CAP, REPLAY_MAX, SECONDS_BAND, TIMEOUT_BAND, winFloorOf,
  LOSS_MAX, EARLY_STAGE_IDS, lossesOf, summarizeLosses, lossVerdict, formatLossTable,
  MAX_SEED, countReplays, formatMemberLevelTable, formatStageTable, formatThroughTable, mergeResults, summarizeMemberLevels, stageVerdict, statsFromTrials, summarizeStage, summarizeThrough, throughVerdict, trialStage, anyOutOfBand,
} from './measure';
import type { StageStat, StageTrial, ThroughRun, ThroughStat } from './measure';
import { expectedSave } from './party';
import { testRegistry } from '../core/testing';

const reg = testRegistry();
const stage = (id: string) => reg.stages.find((s) => s.id === id)!;

const trial = (over: Partial<StageTrial>): StageTrial => ({
  stageId: 'stage2', seed: 1, result: 'victory', seconds: 200, deployed: 8, survivors: 5, pinched: 1, emptySeconds: 20, longestEmptySeconds: 8, below: 'victory', ...over,
});

const OK: StageStat = {
  stageId: 'stage2', name: 'テスト', expectedLevel: 3, trials: 10, winRate: 90, belowRate: 70,
  medianSeconds: 240, timeoutRate: 0, avgSurvivors: 5, avgFallen: 0.4, avgPinched: 2, avgEmpty: 12, avgEmptyShare: 5, avgLongestEmpty: 8, avgDeployed: 8,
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
      medianSeconds: 225, timeoutRate: 25, avgSurvivors: 5, avgFallen: 3, avgDeployed: 8,
    });
  });

  it('ピンチになった仲間の平均は、勝った回だけで数える', () => {
    const s = summarizeStage(stage('stage2'), [
      trial({ result: 'victory', pinched: 2 }),
      trial({ result: 'victory', pinched: 0 }),
      trial({ result: 'defeat', pinched: 5 }),
    ]);
    expect(s.avgPinched).toBe(1);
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

describe('formatStageTable', () => {
  it('倒れた仲間（勝った回の出撃−生き残り）の平均の列が出る', () => {
    const text = formatStageTable([OK]);
    expect(text.split('\n')[0]).toContain('倒れた(平均)');
    expect(text.split('\n')[2]).toContain('| 0.4 |');
  });

  it('倒れた(平均)の後にピンチ(平均)の列があり、値は小数 1 桁', () => {
    const lines = formatStageTable([OK]).split('\n');
    expect(lines[0]).toContain('倒れた(平均) | ピンチ(平均) | 敵なし(秒) | 最長の敵なし(秒) | 判定');
    expect(lines[2]).toContain('| 0.4 | 2.0 | 12.0 | 8.0 |');
  });

  it('ステージ名の | と改行で表が崩れない', () => {
    const row = formatStageTable([{ ...OK, name: 'a|b\nc' }]).split('\n');
    expect(row.length).toBe(3);
    expect(row[2]).toContain('a\\|b c');
  });
});

describe('stageVerdict', () => {
  it('帯の中なら空', () => {
    expect(stageVerdict(OK)).toEqual([]);
  });

  it('帯の端は中、外は項目名が出る（4 つの帯それぞれ。勝率と想定−2 は下端だけ）', () => {
    const wl = winFloorOf('stage2');
    expect(stageVerdict({ ...OK, winRate: wl })).toEqual([]);
    expect(stageVerdict({ ...OK, winRate: 100 })).toEqual([]);
    expect(stageVerdict({ ...OK, winRate: wl - 0.1 })).toEqual(['勝率']);
    const [bl] = belowBandOf('stage2');
    expect(stageVerdict({ ...OK, belowRate: bl })).toEqual([]);
    expect(stageVerdict({ ...OK, belowRate: 100 })).toEqual([]);
    expect(stageVerdict({ ...OK, belowRate: bl - 0.1 })).toEqual(['想定−2']);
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

  it('ステージごとの目安は、想定−2 が減り（stage2 → stage10）、倒れた（上限）が増える（stage2 → stage10）', () => {
    const ids = ['stage2', 'stage3', 'stage4', 'stage5', 'stage6', 'stage7', 'stage8', 'stage9', 'stage10'];
    for (let i = 1; i < ids.length; i++) {
      expect(STAGE_TARGETS[ids[i]!]!.fallen).toBeGreaterThanOrEqual(STAGE_TARGETS[ids[i - 1]!]!.fallen);
      expect(STAGE_TARGETS[ids[i]!]!.below).toBeLessThan(STAGE_TARGETS[ids[i - 1]!]!.below);
    }
    expect(STAGE_TARGETS.stage2).toEqual({ fallen: 0.5, below: 70 });
    expect(STAGE_TARGETS.stage5).toEqual({ fallen: 0.9, below: 61 });
    expect(STAGE_TARGETS.stage9).toEqual({ fallen: 1.8, below: 48 });
    expect(STAGE_TARGETS.stage10).toEqual({ fallen: 2.0, below: 45 });
  });

  it('帯は片側: 倒れたは [0, 目安]、想定−2 は [目安−10, ∞)、勝率の下限はステージ 2〜5 が 90・6〜10 が 60。表に無いステージは既定', () => {
    expect(fallenBandOf('stage2')).toEqual([0, 0.5]);
    expect(fallenBandOf('stage10')).toEqual([0, 2.0]);
    expect(belowBandOf('stage2')).toEqual([60, Infinity]);
    expect(belowBandOf('stage10')).toEqual([35, Infinity]);
    expect(fallenBandOf('x')).toEqual(FALLEN_BAND);
    expect(belowBandOf('x')).toEqual(BELOW_BAND);
    for (const id of ['stage2', 'stage3', 'stage4', 'stage5']) expect(winFloorOf(id)).toBe(90);
    for (const id of ['stage6', 'stage7', 'stage8', 'stage9', 'stage10']) expect(winFloorOf(id)).toBe(60);
    expect(winFloorOf('stage1')).toBe(80);
  });

  it('stageVerdict はそのステージの帯で判定する（易しすぎ＝倒れた 0・ピンチ 0 は外にしない）', () => {
    expect(stageVerdict({ ...OK, stageId: 'stage10', avgFallen: 2.0, belowRate: 45, winRate: 60 })).toEqual([]);
    expect(stageVerdict({ ...OK, stageId: 'stage10', avgFallen: 2.1, belowRate: 45, winRate: 60 })).toEqual(['倒れた']);
    expect(stageVerdict({ ...OK, stageId: 'stage2', avgFallen: 0.6 })).toEqual(['倒れた']);
    expect(stageVerdict({ ...OK, stageId: 'stage2', avgFallen: 0, avgPinched: 0, avgEmptyShare: 0, avgLongestEmpty: 0 })).toEqual([]);
    expect(stageVerdict({ ...OK, stageId: 'stage8', winRate: 60 })).toEqual([]);
    expect(stageVerdict({ ...OK, stageId: 'stage8', winRate: 59.9 })).toEqual(['勝率']);
  });

  it('チュートリアル（stage1）は勝率と時間切れだけ見る', () => {
    const t1: StageStat = { ...OK, stageId: 'stage1', avgFallen: 0, avgPinched: 0, avgEmptyShare: 40, avgLongestEmpty: 9, medianSeconds: 24, belowRate: null };
    expect(stageVerdict(t1)).toEqual([]);
    expect(stageVerdict({ ...t1, winRate: 50 })).toEqual(['勝率']);
    expect(stageVerdict({ ...t1, timeoutRate: 10 })).toEqual(['時間切れ']);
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
    const t = trialStage(reg, stage('stage3'), 1);
    expect(t.below).not.toBeNull();
  });

  it('同じ引数なら同じ結果', () => {
    expect(trialStage(reg, stage('stage3'), 2)).toEqual(trialStage(reg, stage('stage3'), 2));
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

describe('countReplays', () => {
  const save = () => expectedSave(reg, stage('stage2'), 1, 1);

  it('最初から届いていれば 0', () => {
    expect(countReplays(reg, stage('stage1'), save(), 1, 1)).toBe(0);
  });

  it('seed が MAX_SEED を超えるとエラー', () => {
    expect(() => countReplays(reg, stage('stage1'), save(), 3, MAX_SEED + 1)).toThrow(/シード/);
  });

  it('届かないまま 10 回なら 11', () => {
    expect(countReplays(reg, stage('stage1'), save(), reg.growth.maxLevel, 1)).toBe(REPLAY_CAP + 1);
  });

  it('届くまでの回数を返す（負けた回も数える）', () => {
    const n = countReplays(reg, stage('stage1'), save(), 3, 1);
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThanOrEqual(REPLAY_CAP);
  });

  it('同じ引数なら同じ回数、渡したセーブは書き換えない', () => {
    const s = save();
    const before = JSON.stringify(s);
    expect(countReplays(reg, stage('stage1'), s, 3, 2)).toBe(countReplays(reg, stage('stage1'), s, 3, 2));
    expect(JSON.stringify(s)).toBe(before);
  });

  it('負けた回はセーブを変えない（勝てないステージでは、経験値が入らず届かない）', () => {
    const unwinnable = { ...stage('stage1'), enemyLevel: 30 };
    // 倍率が大きいと敵も味方も硬く、レベル差で負けるとは限らない。倍率 1 の登録簿で確かめる
    const plain = { ...reg, growth: { ...reg.growth, hpScale: 1 } };
    expect(countReplays(plain, unwinnable, expectedSave(plain, stage('stage1'), 1, 1), 2, 1)).toBe(REPLAY_CAP + 1);
  });
});

describe('summarizeThrough', () => {
  const run = (stageId: string, replays: number | null, lv: number): ThroughRun => ({
    stageId, cleared: true, attempts: 1, avgLevelOnArrival: lv, levelsOnArrival: { roran: lv }, replays,
  });

  it('到達・平均 Lv・遊び直しの中央値と 10 超の数', () => {
    const runs: ThroughRun[][] = [
      [run('stage1', null, 1), run('stage2', 0, 3)],
      [run('stage1', null, 1), run('stage2', 4, 2)],
      [run('stage1', null, 1), run('stage2', REPLAY_CAP + 1, 1)],
      [run('stage1', null, 1)], // ステージ 2 に着かなかった
    ];
    const stats = summarizeThrough(reg, runs);
    expect(stats.map((s) => s.stageId)).toEqual(reg.stages.map((s) => s.id));
    expect(stats[0]).toMatchObject({ stageId: 'stage1', reached: 4, medianReplays: null, over10: 0, avgLevelOnArrival: 1 });
    expect(stats[1]).toMatchObject({
      stageId: 'stage2', reached: 3, expectedLevel: stage('stage2').expectedLevel, medianReplays: 4, over10: 1, avgLevelOnArrival: 2,
    });
    expect(stats[2]).toMatchObject({ reached: 0, medianReplays: null, avgLevelOnArrival: 0 });
  });

  it('中央値に「10 超」が絡むときは、11 と平均せず 10 超にする', () => {
    const runs: ThroughRun[][] = [
      [run('stage1', null, 1), run('stage2', 0, 1)],
      [run('stage1', null, 1), run('stage2', REPLAY_CAP + 1, 1)],
    ];
    const st = summarizeThrough(reg, runs)[1]!;
    expect(st.medianReplays).toBe(REPLAY_CAP + 1);
    expect(formatThroughTable([st])).toContain('10超');
  });

  it('formatThroughTable: 表に列と判定が出る', () => {
    const text = formatThroughTable(summarizeThrough(reg, [[run('stage1', null, 1), run('stage2', REPLAY_CAP + 1, 1)]]));
    for (const h of ['想定Lv', '到達', '着いたときの平均Lv', '遊び直し(中央値)', '10超(回)', '判定']) expect(text.split('\n')[0]).toContain(h);
    const row2 = text.split('\n').find((l) => l.includes('stage2'))!;
    expect(row2).toContain('10超');
    expect(row2).toContain('帯の外(');
  });
});

describe('throughVerdict', () => {
  const OK_THROUGH: ThroughStat = {
    stageId: 'stage5', reached: 10, expectedLevel: 8, avgLevelOnArrival: 8, medianReplays: 0, over10: 0,
  };

  it('帯の中なら空', () => {
    expect(throughVerdict(OK_THROUGH)).toEqual([]);
  });

  it('着いたときの平均 Lv は 想定Lv より 1 を超えて低いときだけ外（高いのは中）', () => {
    const [lo] = ARRIVAL_BAND;
    expect(throughVerdict({ ...OK_THROUGH, avgLevelOnArrival: 8 + lo })).toEqual([]);
    expect(throughVerdict({ ...OK_THROUGH, avgLevelOnArrival: 8 + 10 })).toEqual([]);
    expect(throughVerdict({ ...OK_THROUGH, avgLevelOnArrival: 8 + lo - 0.1 })).toEqual(['平均Lv']);
  });

  it('ARRIVAL_BAND は [−1, ∞)（想定レベルを着くレベルに合わせ直すので、1 を超えて下回ったらずれ。2026-12-17）', () => {
    expect(ARRIVAL_BAND).toEqual([-1, Infinity]);
  });

  it('遊び直しの中央値は REPLAY_MAX まで（10 超も外）', () => {
    expect(throughVerdict({ ...OK_THROUGH, medianReplays: REPLAY_MAX })).toEqual([]);
    expect(throughVerdict({ ...OK_THROUGH, medianReplays: REPLAY_MAX + 1 })).toEqual(['遊び直し']);
    expect(throughVerdict({ ...OK_THROUGH, medianReplays: REPLAY_CAP + 1 })).toEqual(['遊び直し']);
  });

  it('割り算の誤差で端からわずかにずれても帯の中（ステージの帯も同じ）', () => {
    expect(throughVerdict({ ...OK_THROUGH, avgLevelOnArrival: 8 + ARRIVAL_BAND[0] - 1e-12 })).toEqual([]);
    expect(stageVerdict({ ...OK, winRate: winFloorOf('stage2') - 1e-12 })).toEqual([]);
  });

  it('遊び直しの中央値が偶数個の平均で REPLAY_MAX を超える（3.5 など）と外', () => {
    expect(throughVerdict({ ...OK_THROUGH, medianReplays: REPLAY_MAX + 0.5 })).toEqual(['遊び直し']);
  });

  it('formatThroughTable: 帯の中の行は判定のマスが空、到達 0 の行は「到達」', () => {
    const lines = formatThroughTable([OK_THROUGH, { ...OK_THROUGH, stageId: 'stage6', reached: 0, avgLevelOnArrival: 0, medianReplays: null }]).split('\n');
    expect(lines[2]).toMatch(/\| {2}\|$/);
    expect(lines[3]).toContain('帯の外(到達)');
  });

  it('anyOutOfBand: 到達 0 だけでも true', () => {
    expect(anyOutOfBand([OK], [{ ...OK_THROUGH, reached: 0, avgLevelOnArrival: 0, medianReplays: null }])).toBe(true);
  });

  it('遊び直しを測らないステージ（null）はそこを見ない', () => {
    expect(throughVerdict({ ...OK_THROUGH, medianReplays: null })).toEqual([]);
  });

  it('anyOutOfBand: ステージの表か通しの表のどちらかに判定があれば true', () => {
    expect(anyOutOfBand([OK], [OK_THROUGH])).toBe(false);
    expect(anyOutOfBand([], [])).toBe(false);
    expect(anyOutOfBand([{ ...OK, winRate: 0 }], [OK_THROUGH])).toBe(true);
    expect(anyOutOfBand([OK], [{ ...OK_THROUGH, avgLevelOnArrival: 5 }])).toBe(true);
  });

  it('着いた通しが 0 なら「到達」だけ', () => {
    expect(throughVerdict({ ...OK_THROUGH, reached: 0, avgLevelOnArrival: 0, medianReplays: null })).toEqual(['到達']);
  });
});

describe('mergeResults', () => {
  const t = (seed: number): StageTrial => trial({ seed });
  const file = (name: string, stageTrials: StageTrial[], throughRuns: ThroughRun[][] = []) =>
    ({ name, text: JSON.stringify({ version: 5, stageTrials, throughRuns }) });
  const tr: ThroughRun[] = [{ stageId: 'stage1', cleared: true, attempts: 1, avgLevelOnArrival: 1, levelsOnArrival: { roran: 1 }, replays: null }];

  it('2 ファイルの試行と通しをつなぐ', () => {
    const r = mergeResults([file('a.json', [t(1), t(2)], [tr]), file('b.json', [t(3)], [tr, tr])]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.stageTrials.map((x) => x.seed)).toEqual([1, 2, 3]);
      expect(r.value.throughRuns.length).toBe(3);
    }
  });

  it('JSON でない・version が違う・欄が無い・型が違うファイルは、その名前を含むエラー', () => {
    const bad = [
      { name: 'broken.json', text: '{not json' },
      { name: 'old.json', text: JSON.stringify({ version: 1, stageTrials: [], throughRuns: [] }) },
      { name: 'v2.json', text: JSON.stringify({ version: 2, stageTrials: [], throughRuns: [] }) },
      { name: 'nofield.json', text: JSON.stringify({ version: 5, stageTrials: [] }) },
      { name: 'wrongtype.json', text: JSON.stringify({ version: 5, stageTrials: {}, throughRuns: [] }) },
      { name: 'badrun.json', text: JSON.stringify({ version: 5, stageTrials: [{ stageId: 1 }], throughRuns: [] }) },
    ];
    for (const b of bad) {
      const r = mergeResults([file('good.json', [t(1)]), b]);
      expect(r.ok, b.name).toBe(false);
      if (!r.ok) expect(r.error).toContain(b.name);
    }
  });

  it('同じ（ステージ, シード）が重なるとエラー（ファイル名入り。同じ束を 2 回渡した事故を止める）', () => {
    const r = mergeResults([file('a.json', [t(1)]), file('b.json', [t(2), t(1)])]);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toContain('b.json');
      expect(r.error).toContain('stage2');
    }
    expect(mergeResults([file('a.json', [t(1)]), file('b.json', [trial({ stageId: 'stage3', seed: 1 })])]).ok).toBe(true);
  });

  it('ファイルが 1 つも無ければエラー', () => {
    expect(mergeResults([]).ok).toBe(false);
  });
});

describe('statsFromTrials', () => {
  it('ステージの並びで、試行のあるステージだけ集計する', () => {
    const stats = statsFromTrials(reg, [
      trial({ stageId: 'stage3', seed: 1 }), trial({ stageId: 'stage2', seed: 1 }), trial({ stageId: 'stage3', seed: 2, result: 'defeat' }),
    ]);
    expect(stats.map((s) => s.stageId)).toEqual(['stage2', 'stage3']);
    expect(stats[1]).toMatchObject({ trials: 2, winRate: 50 });
  });
});

describe('summarizeMemberLevels / formatMemberLevelTable', () => {
  const last = reg.stages[reg.stages.length - 1]!.id;
  const run = (stageId: string, levels: Record<string, number>): ThroughRun => ({
    stageId, cleared: true, attempts: 1, avgLevelOnArrival: 1, levelsOnArrival: levels, replays: null,
  });

  it('最後のステージに着いた通しだけで、仲間ごとの平均レベルと通しの数を出す', () => {
    const runs: ThroughRun[][] = [
      [run('stage1', { roran: 1 }), run(last, { roran: 10, ines: 8 })],
      [run('stage1', { roran: 1 }), run(last, { roran: 12 })],
      [run('stage1', { roran: 1 }), run('stage2', { roran: 50 })], // 途中で止まった通しは使わない
    ];
    const s = summarizeMemberLevels(reg, runs);
    expect(s.stageId).toBe(last);
    expect(s.reached).toBe(2);
    expect(s.levels).toEqual([{ id: 'roran', mean: 11, count: 2 }, { id: 'ines', mean: 8, count: 1 }]);
  });

  it('表は見出しと 1 行（名前は仲間の定義の name）。着いた通しが無ければ 1 行の知らせ', () => {
    const text = formatMemberLevelTable(reg, summarizeMemberLevels(reg, [[run(last, { roran: 10 })]]));
    expect(text.split('\n')[0]).toContain('平均Lv');
    expect(text).toContain(`| ${reg.units.get('roran')!.name} | 10.0 | 1 |`);
    expect(formatMemberLevelTable(reg, summarizeMemberLevels(reg, []))).toContain('最後のステージに着いた通しが無い');
  });

  it('レベルの欄が無い（版 1 の）通しは mergeResults が弾く', () => {
    const bad = JSON.stringify({ version: 5, stageTrials: [], throughRuns: [[{ stageId: 'stage1', cleared: true, attempts: 1, avgLevelOnArrival: 1, replays: null }]] });
    const r = mergeResults([{ name: 'nolevels.json', text: bad }]);
    expect(r.ok).toBe(false);
  });
});

describe('敵なし（emptySeconds）の集計', () => {
  it('敵が 1 体もいなかった秒数の平均は、勝った回だけで数える', () => {
    const s = summarizeStage(stage('stage2'), [
      trial({ result: 'victory', emptySeconds: 30 }),
      trial({ result: 'victory', emptySeconds: 10 }),
      trial({ result: 'defeat', emptySeconds: 500 }),
    ]);
    expect(s.avgEmpty).toBe(20);
  });

  it('表に「敵なし(秒)」の列が出る', () => {
    const text = formatStageTable([OK]);
    expect(text).toContain('敵なし(秒)');
    expect(text).toContain('| 12.0 |');
  });

  it('JSON の試行に emptySeconds が無いと弾く', () => {
    const bad = JSON.stringify({ version: 5, stageTrials: [{ stageId: 'stage2', seed: 1, result: 'victory', seconds: 1, deployed: 1, survivors: 1, pinched: 0, below: null }], throughRuns: [] });
    const r = mergeResults([{ name: 'bad.json', text: bad }]);
    expect(r.ok).toBe(false);
  });
});

describe('敵なし・倒れた・ピンチの帯', () => {
  it('敵なしの割合と、最長の敵なしの平均は、勝った回だけで数える', () => {
    const s = summarizeStage(stage('stage2'), [
      trial({ result: 'victory', seconds: 200, emptySeconds: 20, longestEmptySeconds: 6 }),
      trial({ result: 'victory', seconds: 100, emptySeconds: 0, longestEmptySeconds: 0 }),
      trial({ result: 'defeat', seconds: 50, emptySeconds: 50, longestEmptySeconds: 50 }),
    ]);
    expect(s.avgEmptyShare).toBeCloseTo(5, 6); // (10% + 0%) / 2
    expect(s.avgLongestEmpty).toBe(3);
  });

  it('倒れた・ピンチ・敵なしの割合・最長の敵なし: 帯の端は中、外は項目名が出る', () => {
    const [fl, fh] = fallenBandOf('stage2');
    expect(stageVerdict({ ...OK, avgFallen: fl })).toEqual([]);
    expect(stageVerdict({ ...OK, avgFallen: fh })).toEqual([]);
    expect(stageVerdict({ ...OK, avgFallen: fh + 0.1 })).toEqual(['倒れた']);
    const [pl, ph] = PINCH_BAND;
    expect(pl).toBe(0);
    expect(stageVerdict({ ...OK, avgPinched: pl })).toEqual([]);
    expect(stageVerdict({ ...OK, avgPinched: ph })).toEqual([]);
    expect(stageVerdict({ ...OK, avgPinched: ph + 0.1 })).toEqual(['ピンチ']);
    const [el, eh] = EMPTY_SHARE_BAND;
    expect(stageVerdict({ ...OK, avgEmptyShare: el })).toEqual([]);
    expect(stageVerdict({ ...OK, avgEmptyShare: eh })).toEqual([]);
    expect(stageVerdict({ ...OK, avgEmptyShare: eh + 0.1 })).toEqual(['敵なし']);
    const [ll, lh] = LONGEST_EMPTY_BAND;
    expect(stageVerdict({ ...OK, avgLongestEmpty: ll })).toEqual([]);
    expect(stageVerdict({ ...OK, avgLongestEmpty: lh })).toEqual([]);
    expect(stageVerdict({ ...OK, avgLongestEmpty: lh + 0.1 })).toEqual(['最長の敵なし']);
  });

  it('勝った回が無いステージは、倒れた・ピンチ・敵なしの帯を見ない（負けの回の数字で判定しない）', () => {
    const s = summarizeStage(stage('stage2'), [trial({ result: 'defeat', below: 'defeat' })]);
    expect(stageVerdict(s)).toEqual(['勝率', '想定−2', 'クリアの秒']);
  });
});

const OK_THROUGH_FOR_LOSS: ThroughStat = { stageId: 'stage5', reached: 10, expectedLevel: 8, avgLevelOnArrival: 8, medianReplays: 0, over10: 0 };

describe('通しの負けの合計', () => {
  const run = (stageId: string, attempts: number, cleared = true): ThroughRun => ({
    stageId, cleared, attempts, avgLevelOnArrival: 5, levelsOnArrival: { roran: 5 }, replays: null,
  });

  it('lossesOf: クリアしたステージは attempts − 1、打ち切られた通しは試行の全部を負けに数える', () => {
    expect(lossesOf(run('stage3', 1))).toBe(0);
    expect(lossesOf(run('stage3', 3))).toBe(2);
    expect(lossesOf(run('stage3', 5, false))).toBe(5);
  });

  it('summarizeLosses: 通しごとにステージ 2 以降の負けを合計し（ステージ 1 は数えない）、中央値を出す。early はステージ 2〜5 だけ', () => {
    expect(EARLY_STAGE_IDS).toEqual(['stage2', 'stage3', 'stage4', 'stage5']);
    const runs: ThroughRun[][] = [
      [run('stage1', 2), run('stage2', 1), run('stage6', 4)], // ステージ 1 は数えない。合計 0 + 3 = 3、early 0
      [run('stage1', 1), run('stage3', 2), run('stage7', 2)], // 合計 0 + 1 + 1 = 2、early 1
      [run('stage1', 1), run('stage2', 1), run('stage8', 5, false)], // 合計 0 + 0 + 5 = 5、early 0
    ];
    expect(summarizeLosses(runs)).toEqual({ runs: 3, medianTotal: 3, medianEarly: 0, medianSecond: 0 });
  });

  it('summarizeLosses: 通しが 0 本なら全部 0', () => {
    expect(summarizeLosses([])).toEqual({ runs: 0, medianTotal: 0, medianEarly: 0, medianSecond: 0 });
  });

  it('lossVerdict: 合計の中央値 4 は帯の中、5 は帯の外。序盤 0 は中、1 は外', () => {
    expect(LOSS_MAX).toBe(4);
    expect(lossVerdict({ runs: 10, medianTotal: 4, medianEarly: 0, medianSecond: 0 })).toEqual([]);
    expect(lossVerdict({ runs: 10, medianTotal: 0, medianEarly: 0, medianSecond: 0 })).toEqual([]);
    expect(lossVerdict({ runs: 10, medianTotal: 5, medianEarly: 0, medianSecond: 0 })).toEqual(['前半の負け']);
    expect(lossVerdict({ runs: 10, medianTotal: 2, medianEarly: 1, medianSecond: 0 })).toEqual(['序盤の負け']);
    expect(lossVerdict({ runs: 10, medianTotal: 6, medianEarly: 1, medianSecond: 0 })).toEqual(['前半の負け', '序盤の負け']);
  });

  it('formatLossTable: 中央値と判定が出る', () => {
    const lines = formatLossTable({ runs: 10, medianTotal: 5, medianEarly: 0, medianSecond: 0 }).split('\n');
    expect(lines[0]).toContain('前半（ステージ 2〜10）の負け(中央値)');
    expect(lines[0]).toContain('後半（ステージ 11〜）の負け');
    expect(lines[2]).toContain('| 10 | 5.0 | 0.0 | 0.0 |');
    expect(lines[2]).toContain('帯の外(前半の負け)');
  });

  it('anyOutOfBand: 負けの表だけが外でも true', () => {
    expect(anyOutOfBand([OK], [OK_THROUGH_FOR_LOSS], { runs: 10, medianTotal: 9, medianEarly: 0, medianSecond: 0 })).toBe(true);
    expect(anyOutOfBand([OK], [OK_THROUGH_FOR_LOSS], { runs: 10, medianTotal: 3, medianEarly: 0, medianSecond: 0 })).toBe(false);
  });
});

describe('ステージ 11 以降の帯', () => {
  const ids = ['stage11', 'stage12', 'stage13', 'stage14', 'stage15'];
  const run = (stageId: string, attempts: number): ThroughRun => ({
    stageId, cleared: true, attempts, avgLevelOnArrival: 17, levelsOnArrival: { roran: 17 }, replays: null,
  });

  it('勝率の下限は 60、倒れた・想定−2 は 11 からやさしく始めて 15 へ難しくする', () => {
    for (const id of ids) expect(winFloorOf(id)).toBe(60);
    expect(STAGE_TARGETS.stage11).toEqual({ fallen: 1.2, below: 55 });
    expect(STAGE_TARGETS.stage12).toEqual({ fallen: 1.4, below: 53 });
    expect(STAGE_TARGETS.stage13).toEqual({ fallen: 1.6, below: 51 });
    expect(STAGE_TARGETS.stage14).toEqual({ fallen: 1.8, below: 48 });
    expect(STAGE_TARGETS.stage15).toEqual({ fallen: 2.0, below: 45 });
    expect(STAGE_TARGETS.stage16).toEqual({ fallen: 1.6, below: 52 });
    expect(STAGE_TARGETS.stage17).toEqual({ fallen: 1.7, below: 50 });
    expect(STAGE_TARGETS.stage18).toEqual({ fallen: 1.8, below: 48 });
    expect(STAGE_TARGETS.stage19).toEqual({ fallen: 1.9, below: 46 });
    expect(STAGE_TARGETS.stage20).toEqual({ fallen: 2.0, below: 45 });
  });

  it('負けは 2〜10 と 11 以降を別々に数える', () => {
    expect(SECOND_STAGE_IDS).toEqual(Array.from({ length: 10 }, (_, i) => `stage${i + 11}`));
    expect(summarizeLosses([[run('stage6', 2), run('stage12', 3)]]))
      .toEqual({ runs: 1, medianTotal: 1, medianEarly: 0, medianSecond: 2 });
  });

  it('後半の負けは中央値 4 は帯の中、5 は帯の外', () => {
    expect(lossVerdict({ runs: 10, medianTotal: 0, medianEarly: 0, medianSecond: 4 })).toEqual([]);
    expect(lossVerdict({ runs: 10, medianTotal: 0, medianEarly: 0, medianSecond: 5 })).toEqual(['後半の負け']);
  });
});
