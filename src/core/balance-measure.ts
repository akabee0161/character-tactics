/**
 * ステージごとの測定・集計・帯・表（純ロジック）。ボットと 1 戦は balance.ts、編成と想定レベルのセーブは balance-party.ts。
 *
 * 測り方: そのステージの想定レベル（StageDef.expectedLevel）の前後に散らしたセーブで、ランダムな編成で挑み、
 * 1 回目の結果を見る。想定レベル −2 でも同じ編成で 1 回挑む（−2 が 1 未満になるステージは測らない）。
 * 帯の数字は仮（工程 2〜4 で依頼者と決め直す）。
 */
import type { Registry } from '../engine/registry';
import type { StageDef } from '../engine/schema';
import { runBattle } from './balance';
import type { BattleOutcome } from './balance';
import { expectedSave, randomSortie } from './balance-party';

/** 想定レベルの 1 回目の勝率（％） */
export const WIN_BAND: [number, number] = [80, 100];
/** 想定レベル −2 の 1 回目の勝率（％） */
export const BELOW_BAND: [number, number] = [35, 65];
/** 想定レベルでクリアした回の秒の中央値 */
export const SECONDS_BAND: [number, number] = [180, 300];
/** 時間切れの割合（％） */
export const TIMEOUT_BAND: [number, number] = [0, 5];

/** 想定レベルから、これだけ下げたレベルでも測る */
export const BELOW_GAP = 2;

export type BattleResult = BattleOutcome['result'];

export type StageTrial = {
  stageId: string;
  seed: number;
  result: BattleResult;
  seconds: number;
  deployed: number;
  survivors: number;
  /** 想定 −2 の 1 回目。測らないとき（想定 −2 が 1 未満）は null */
  below: BattleResult | null;
};

/**
 * 1 シード分の測定。編成は randomSortie(reg, stage, members, seed)。想定レベルのセーブは expectedSave(…, seed)。
 * 戦いのシードは seed * 100（想定）と seed * 100 + 1（想定 −2。同じ編成）
 */
export function trialStage(reg: Registry, stage: StageDef, seed: number): StageTrial {
  const save = expectedSave(reg, stage, stage.expectedLevel, seed);
  const sortie = randomSortie(reg, stage, save.members, seed);
  const main = runBattle(reg, stage, save, seed * 100, sortie);
  let below: BattleResult | null = null;
  const lowLevel = stage.expectedLevel - BELOW_GAP;
  if (lowLevel >= 1) {
    below = runBattle(reg, stage, expectedSave(reg, stage, lowLevel, seed), seed * 100 + 1, sortie).result;
  }
  return {
    stageId: stage.id, seed, result: main.result, seconds: main.seconds,
    deployed: main.deployed, survivors: main.survivors, below,
  };
}

export type StageStat = {
  stageId: string;
  name: string;
  expectedLevel: number;
  trials: number;
  /** 想定レベルの 1 回目の勝率（％） */
  winRate: number;
  /** 想定 −2 の 1 回目の勝率（％）。測っていないステージは null */
  belowRate: number | null;
  /** 想定レベルで勝った回の秒の中央値（勝った回が無ければ 0） */
  medianSeconds: number;
  /** 想定レベルで時間切れになった割合（％） */
  timeoutRate: number;
  /** 想定レベルで勝った回の、生き残りの平均 */
  avgSurvivors: number;
  avgDeployed: number;
};

export function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const a = [...xs].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 === 1 ? a[m]! : (a[m - 1]! + a[m]!) / 2;
}

const mean = (xs: number[]): number => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
const percent = (n: number, of: number): number => (of === 0 ? 0 : (n / of) * 100);

export function summarizeStage(stage: StageDef, trials: StageTrial[]): StageStat {
  const won = trials.filter((t) => t.result === 'victory');
  const measuredBelow = trials.flatMap((t) => (t.below === null ? [] : [t.below]));
  return {
    stageId: stage.id,
    name: stage.name,
    expectedLevel: stage.expectedLevel,
    trials: trials.length,
    winRate: percent(won.length, trials.length),
    belowRate: measuredBelow.length === 0 ? null : percent(measuredBelow.filter((r) => r === 'victory').length, measuredBelow.length),
    medianSeconds: median(won.map((t) => t.seconds)),
    timeoutRate: percent(trials.filter((t) => t.result === 'timeout').length, trials.length),
    avgSurvivors: mean(won.map((t) => t.survivors)),
    avgDeployed: mean(trials.map((t) => t.deployed)),
  };
}

const outside = (v: number, band: [number, number]): boolean => v < band[0] || v > band[1];

/** 帯の外になった項目の名前（空なら帯の中）。想定 −2 を測っていない（belowRate が null）ステージはそこを見ない */
export function stageVerdict(s: StageStat): string[] {
  const out: string[] = [];
  if (outside(s.winRate, WIN_BAND)) out.push('勝率');
  if (s.belowRate !== null && outside(s.belowRate, BELOW_BAND)) out.push('想定−2');
  if (outside(s.medianSeconds, SECONDS_BAND)) out.push('クリアの秒');
  if (outside(s.timeoutRate, TIMEOUT_BAND)) out.push('時間切れ');
  return out;
}

export function formatStageTable(stats: StageStat[]): string {
  const lines = [
    '| ステージ | 名前 | 想定Lv | 回数 | 勝率(%) | 想定−2(%) | クリア(秒) | 時間切れ(%) | 出撃(平均) | 生き残り(平均) | 判定 |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
  ];
  for (const s of stats) {
    const verdict = stageVerdict(s);
    lines.push(
      `| ${s.stageId} | ${s.name} | ${s.expectedLevel} | ${s.trials} | ${s.winRate.toFixed(1)}`
      + ` | ${s.belowRate === null ? '-' : s.belowRate.toFixed(1)}`
      + ` | ${s.medianSeconds > 0 ? s.medianSeconds.toFixed(1) : '-'} | ${s.timeoutRate.toFixed(1)}`
      + ` | ${s.avgDeployed.toFixed(1)} | ${s.avgSurvivors.toFixed(1)}`
      + ` | ${verdict.length === 0 ? '' : `帯の外(${verdict.join('・')})`} |`,
    );
  }
  return lines.join('\n');
}
