/**
 * ステージごとの測定・集計・帯・表（純ロジック）。ボットと 1 戦は bot.ts、編成と想定レベルのセーブは party.ts。
 *
 * 測り方: そのステージの想定レベル（StageDef.expectedLevel）の前後に散らしたセーブで、ランダムな編成で挑み、
 * 1 回目の結果を見る。想定レベル −2 でも同じ編成で 1 回挑む（−2 が 1 未満になるステージは測らない）。
 * 帯の数字は仮（工程 2〜4 で依頼者と決め直す）。
 */
import type { Registry } from '../engine/registry';
import type { StageDef } from '../engine/schema/stage';
import { runBattle } from './bot';
import type { BattleOutcome } from './bot';
import { expectedSave, randomSortie } from './party';
import { partyIds } from '../core/party';
import { applyStageClear } from '../save/progression';
import { newSave } from '../save/save';
import type { SaveData } from '../save/save';

/**
 * 帯は片側（2026-12-17 依頼者の合意）: 易しすぎ（上端）は判定しない。厳しすぎ・壊れ（下端）だけを判定する。
 * 値は仮で、工程 5 の測定で依頼者に示して直す。
 */
/** 想定レベルの 1 回目の勝率（％）の下限。ステージ 2〜5 は 90（レベル上げなしで進める）、6〜20 は 60（工夫すれば勝て、勝てなければレベル上げ）。それ以外（ステージ 1 ほか）は 80 */
export const WIN_FLOOR = 80;
export const WIN_FLOOR_EARLY = 90;
export const WIN_FLOOR_LATE = 60;
/** 想定レベル −2 の 1 回目の勝率（％）。表に無いステージの下限 */
export const BELOW_BAND: [number, number] = [35, Infinity];
/** 想定レベルでクリアした回の秒の中央値。ステージ 3（殲滅・約 108 秒。依頼者が「いい感じ」）が入るよう下端を 90 にした */
export const SECONDS_BAND: [number, number] = [90, 300];

/**
 * ステージごとの難しさの目安（2026-12-13 工程 3、2026-12-17 工程 5 で片側に）。fallen = 倒れた（勝った回の平均、人）の上限、
 * below = 想定−2 の勝率（％）。後半ほど倒れやすく、レベル不足に厳しい。帯は倒れた [0, fallen]・想定−2 [below − 10, ∞)。
 * ステージ 1 は対象外（TUTORIAL_STAGE_IDS）
 */
export const STAGE_TARGETS: Readonly<Record<string, { fallen: number; below: number }>> = {
  stage2: { fallen: 0.5, below: 70 },
  stage3: { fallen: 0.5, below: 67 },
  stage4: { fallen: 0.7, below: 64 },
  stage5: { fallen: 0.9, below: 61 },
  stage6: { fallen: 1.2, below: 58 },
  stage7: { fallen: 1.4, below: 54 },
  stage8: { fallen: 1.6, below: 51 },
  stage9: { fallen: 1.8, below: 48 },
  stage10: { fallen: 2.0, below: 45 },
  // ステージ 11 以降は 11 でいったんやさしくして、また難しくする（2026-12-21 設計）
  stage11: { fallen: 1.2, below: 55 },
  stage12: { fallen: 1.4, below: 53 },
  stage13: { fallen: 1.6, below: 51 },
  stage14: { fallen: 1.8, below: 48 },
  stage15: { fallen: 2.0, below: 45 },
  stage16: { fallen: 1.6, below: 52 },
  stage17: { fallen: 1.7, below: 50 },
  stage18: { fallen: 1.8, below: 48 },
  stage19: { fallen: 1.9, below: 46 },
  stage20: { fallen: 2.0, below: 45 },
};
/** 勝率と時間切れだけ見るステージ（倒れた・ピンチ・敵なしなどの帯は見ない） */
export const TUTORIAL_STAGE_IDS: readonly string[] = ['stage1'];

export function fallenBandOf(stageId: string): [number, number] {
  const t = STAGE_TARGETS[stageId];
  return t === undefined ? FALLEN_BAND : [0, t.fallen];
}
export function belowBandOf(stageId: string): [number, number] {
  const t = STAGE_TARGETS[stageId];
  return t === undefined ? BELOW_BAND : [t.below - 10, Infinity];
}
/** 後半のステージ（11〜20）。勝率の下限は 6〜10 と同じで、通しの負けは 2〜10 と別に数える */
export const SECOND_STAGE_IDS: readonly string[] = Array.from({ length: 10 }, (_, i) => `stage${i + 11}`);
const EARLY_STAGES_FOR_WIN: readonly string[] = ['stage2', 'stage3', 'stage4', 'stage5'];
const LATE_STAGES_FOR_WIN: readonly string[] = ['stage6', 'stage7', 'stage8', 'stage9', 'stage10', ...SECOND_STAGE_IDS];
/** 想定レベルの 1 回目の勝率の下限（％） */
export function winFloorOf(stageId: string): number {
  if (EARLY_STAGES_FOR_WIN.includes(stageId)) return WIN_FLOOR_EARLY;
  if (LATE_STAGES_FOR_WIN.includes(stageId)) return WIN_FLOOR_LATE;
  return WIN_FLOOR;
}
/** 時間切れの割合（％） */
export const TIMEOUT_BAND: [number, number] = [0, 5];
/** 倒れた仲間（勝った回の平均、人）。子供向けは人が遊んで 1 人前後が目標（2026-12-13 依頼者）。ボットは退かず人より倒れるので、ボットの帯は 2 人以下に緩める（依頼者了承）。下限は置かない（ステージ 1 は倒れなくてよい）。ステージごとの目安がある所は fallenBandOf */
export const FALLEN_BAND: [number, number] = [0, 2];
/** ピンチになった仲間（勝った回の平均、人）の上限。厳しすぎを見る（2026-12-13 私の判断）。下限（力押しの楽勝）は、帯を片側にした 2026-12-17 に外した */
export const PINCH_BAND: [number, number] = [0, 4];
/** 敵が 1 体もいない時間が戦闘に占める割合（％。勝った回の平均）。ダレの目安（2026-12-13 依頼者の感想から。全体の約 5% 以下） */
export const EMPTY_SHARE_BAND: [number, number] = [0, 5];
/** 敵が 1 体もいない状態が続いた最長の秒数（勝った回の平均）。平均が小さくても 1 回の空白が長いとダレる（私の判断。意図した切れ目の長さの上限） */
export const LONGEST_EMPTY_BAND: [number, number] = [0, 10];

/**
 * シードの上限。通しの遊び直しは seed * 1000 + k を戦いのシードにし、makeRng は 32 ビットに丸めるため、
 * 上限を超えると別のシードが同じ抽選になる（1,000,000 * 1000 + 9 < 2^32）
 */
export const MAX_SEED = 1_000_000;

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
  /** 戦闘の終わりに、HP が PINCH_RATIO を下回ったことのある味方の数 */
  pinched: number;
  /** 戦闘中に、生きている敵が 1 体もいなかった秒数 */
  emptySeconds: number;
  /** 敵が 1 体もいない状態が続いた最長の秒数 */
  longestEmptySeconds: number;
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
    deployed: main.deployed, survivors: main.survivors, pinched: main.pinched, emptySeconds: main.emptySeconds, longestEmptySeconds: main.longestEmptySeconds, below,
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
  /** 勝った回の、倒れた仲間（出撃 − 生き残り）の平均 */
  avgFallen: number;
  /** 勝った回の、ピンチ（HP が PINCH_RATIO を下回った）になった仲間の数の平均 */
  avgPinched: number;
  /** 勝った回の、敵が 1 体もいなかった秒数の平均（波の合間の「ダレ」の目安） */
  avgEmpty: number;
  /** 勝った回の、敵なしが戦闘に占める割合（％）の平均 */
  avgEmptyShare: number;
  /** 勝った回の、最長の敵なし（秒）の平均 */
  avgLongestEmpty: number;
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
    avgFallen: mean(won.map((t) => t.deployed - t.survivors)),
    avgPinched: mean(won.map((t) => t.pinched)),
    avgEmpty: mean(won.map((t) => t.emptySeconds)),
    avgEmptyShare: mean(won.map((t) => percent(t.emptySeconds, t.seconds))),
    avgLongestEmpty: mean(won.map((t) => t.longestEmptySeconds)),
    avgDeployed: mean(trials.map((t) => t.deployed)),
  };
}

/** 平均・割合の割り算の誤差（10.999999999999998 など）で、ちょうど端の値を外と見ないための幅 */
const EPS = 1e-9;
const outside = (v: number, band: [number, number]): boolean => v < band[0] - EPS || v > band[1] + EPS;

/** 帯の外になった項目の名前（空なら帯の中）。想定 −2 を測っていない（belowRate が null）ステージはそこを見ない */
export function stageVerdict(s: StageStat): string[] {
  const out: string[] = [];
  if (s.winRate < winFloorOf(s.stageId) - EPS) out.push('勝率');
  if (TUTORIAL_STAGE_IDS.includes(s.stageId)) {
    if (outside(s.timeoutRate, TIMEOUT_BAND)) out.push('時間切れ');
    return out;
  }
  if (s.belowRate !== null && outside(s.belowRate, belowBandOf(s.stageId))) out.push('想定−2');
  if (outside(s.medianSeconds, SECONDS_BAND)) out.push('クリアの秒');
  if (outside(s.timeoutRate, TIMEOUT_BAND)) out.push('時間切れ');
  // 倒れた・ピンチ・敵なしは勝った回の平均なので、勝った回が無いステージは見ない
  if (s.winRate > 0) {
    if (outside(s.avgFallen, fallenBandOf(s.stageId))) out.push('倒れた');
    if (outside(s.avgPinched, PINCH_BAND)) out.push('ピンチ');
    if (outside(s.avgEmptyShare, EMPTY_SHARE_BAND)) out.push('敵なし');
    if (outside(s.avgLongestEmpty, LONGEST_EMPTY_BAND)) out.push('最長の敵なし');
  }
  return out;
}

/** 表の 1 マスに入れる文字列（| と改行で表が崩れないようにする） */
const cell = (text: string): string => text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

export function formatStageTable(stats: StageStat[]): string {
  const lines = [
    '| ステージ | 名前 | 想定Lv | 回数 | 勝率(%) | 想定−2(%) | クリア(秒) | 時間切れ(%) | 出撃(平均) | 生き残り(平均) | 倒れた(平均) | ピンチ(平均) | 敵なし(秒) | 最長の敵なし(秒) | 判定 |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ];
  for (const s of stats) {
    const verdict = stageVerdict(s);
    lines.push(
      `| ${s.stageId} | ${cell(s.name)} | ${s.expectedLevel} | ${s.trials} | ${s.winRate.toFixed(1)}`
      + ` | ${s.belowRate === null ? '-' : s.belowRate.toFixed(1)}`
      + ` | ${s.medianSeconds > 0 ? s.medianSeconds.toFixed(1) : '-'} | ${s.timeoutRate.toFixed(1)}`
      + ` | ${s.avgDeployed.toFixed(1)} | ${s.avgSurvivors.toFixed(1)} | ${s.avgFallen.toFixed(1)} | ${s.avgPinched.toFixed(1)} | ${s.avgEmpty.toFixed(1)} | ${s.avgLongestEmpty.toFixed(1)}`
      + ` | ${verdict.length === 0 ? '' : `帯の外(${verdict.join('・')})`} |`,
    );
  }
  return lines.join('\n');
}

/** 通しで、負け・時間切れのとき同じステージをやり直す最大の回数 */
export const MAX_ATTEMPTS = 5;
/** 遊び直しの回数の上限。届かなければ REPLAY_CAP + 1（「10 超」） */
export const REPLAY_CAP = 10;

export type ThroughRun = {
  stageId: string;
  cleared: boolean;
  attempts: number;
  /** そのステージに着いたときの、仲間全員（partyIds）の平均レベル */
  avgLevelOnArrival: number;
  /** そのステージに着いたときの、仲間全員（partyIds）のレベル。仲間の ID → レベル */
  levelsOnArrival: Record<string, number>;
  /** 前のステージを遊び直して想定レベルに届くまでの回数。上限を超えたら REPLAY_CAP + 1。ステージ 1 は null */
  replays: number | null;
};

const levelsOf = (reg: Registry, save: SaveData): Record<string, number> =>
  Object.fromEntries(partyIds(reg, save.members).map((id) => [id, save.units[id]?.level ?? 1]));

const averageLevel = (reg: Registry, save: SaveData): number => {
  const ids = partyIds(reg, save.members);
  return ids.length === 0 ? 0 : ids.reduce((a, id) => a + (save.units[id]?.level ?? 1), 0) / ids.length;
};

/**
 * save から prev を、毎回 randomSortie で選び直して遊ぶ。勝てば applyStageClear で経験値を入れ、
 * 負け・時間切れも 1 回と数えるがセーブは変えない（渡した save も書き換えない）。
 * 仲間全員の平均レベルが target 以上になった回数を返す（最初から届いていれば 0。REPLAY_CAP 回で届かなければ REPLAY_CAP + 1）。
 * k 回目（0 始まり）の編成と戦いのシードは seed * 1000 + k
 */
export function countReplays(reg: Registry, prev: StageDef, save: SaveData, target: number, seed: number): number {
  if (!Number.isInteger(seed) || seed < 1 || seed > MAX_SEED) {
    throw new Error(`シードは 1〜${MAX_SEED} の整数にしてください: ${seed}`);
  }
  let cur = save;
  if (averageLevel(reg, cur) >= target) return 0;
  for (let k = 0; k < REPLAY_CAP; k++) {
    const battleSeed = seed * 1000 + k;
    const out = runBattle(reg, prev, cur, battleSeed, randomSortie(reg, prev, cur.members, battleSeed));
    if (out.result === 'victory') cur = applyStageClear(reg, cur, prev.id, out.state).save;
    if (averageLevel(reg, cur) >= target) return k + 1;
  }
  return REPLAY_CAP + 1;
}

/**
 * newSave から stages（省略時は reg.stages）の順に 1 本通す。勝てばセーブを持ち越し、負け・時間切れならセーブを変えず
 * 同じ編成で同じステージをやり直す（最大 MAX_ATTEMPTS 回）。勝てなければそこで打ち切る（最後の要素が cleared:false）。
 * 各ステージの編成は randomSortie(reg, stage, save.members, seed * 100 + i)（i はステージの番号）で 1 回だけ選ぶ。
 * 戦いのシードは seed * 100 + 試行番号（0 始まり）。
 * 各ステージ（2 つ目以降）に着いた時点のセーブから枝分かれして、直前のステージの遊び直しの回数も測る（通しの続きには反映しない）
 */
export function playThrough(reg: Registry, seed: number, stages: readonly StageDef[] = reg.stages): ThroughRun[] {
  const runs: ThroughRun[] = [];
  let save: SaveData = newSave(reg);
  for (let i = 0; i < stages.length; i++) {
    const stage = stages[i]!;
    const avgLevelOnArrival = averageLevel(reg, save);
    const levelsOnArrival = levelsOf(reg, save);
    const prev = stages[i - 1];
    const replays = prev ? countReplays(reg, prev, save, stage.expectedLevel, seed) : null;
    const sortie = randomSortie(reg, stage, save.members, seed * 100 + i);
    let attempts = 0;
    let cleared = false;
    while (attempts < MAX_ATTEMPTS && !cleared) {
      const out = runBattle(reg, stage, save, seed * 100 + attempts, sortie);
      attempts++;
      if (out.result === 'victory') {
        cleared = true;
        save = applyStageClear(reg, save, stage.id, out.state).save;
      }
    }
    runs.push({ stageId: stage.id, cleared, attempts, avgLevelOnArrival, levelsOnArrival, replays });
    if (!cleared) break;
  }
  return runs;
}

export type ThroughStat = {
  stageId: string;
  /** そのステージに着いた通しの数 */
  reached: number;
  expectedLevel: number;
  /** 着いたときの仲間全員の平均レベルの平均 */
  avgLevelOnArrival: number;
  /** 遊び直しの回数の中央値（ステージ 1・着いた通しが無いときは null）。REPLAY_CAP + 1 は「10 超」 */
  medianReplays: number | null;
  /** 遊び直しが REPLAY_CAP 回で届かなかった通しの数 */
  over10: number;
};

/** 遊び直しの中央値。中央の値に「10 超」（REPLAY_CAP + 1）が絡むときは 11 と平均せず「10 超」にする */
function medianReplays(xs: number[]): number {
  const a = [...xs].sort((x, y) => x - y);
  const m = a.length >> 1;
  const mid = a.length % 2 === 1 ? [a[m]!] : [a[m - 1]!, a[m]!];
  return mid.some((n) => n > REPLAY_CAP) ? REPLAY_CAP + 1 : median(xs);
}

/** runs は通し（シード）ごとの結果 */
export function summarizeThrough(reg: Registry, runs: ThroughRun[][]): ThroughStat[] {
  return reg.stages.map((stage) => {
    const reached = runs.flatMap((r) => r.filter((x) => x.stageId === stage.id));
    const replays = reached.flatMap((x) => (x.replays === null ? [] : [x.replays]));
    return {
      stageId: stage.id,
      reached: reached.length,
      expectedLevel: stage.expectedLevel,
      avgLevelOnArrival: mean(reached.map((x) => x.avgLevelOnArrival)),
      medianReplays: replays.length === 0 ? null : medianReplays(replays),
      over10: replays.filter((n) => n > REPLAY_CAP).length,
    };
  });
}

/**
 * 通しで着いたときの平均レベル − 想定レベルの帯。片側（2026-12-17）: 想定レベルを着くレベルに合わせ直すので、
 * 1 を超えて下回ったらずれ。上（易しすぎ）は見ない
 */
export const ARRIVAL_BAND: [number, number] = [-1, Infinity];
/** 遊び直しの回数の中央値の上限（無理のない回数） */
export const REPLAY_MAX = 3;

/**
 * 通しの帯の外になった項目の名前（空なら帯の中）。着いた通しが 0 なら「到達」だけを返す。
 * 遊び直しを測らないステージ（medianReplays が null）はそこを見ない
 */
export function throughVerdict(s: ThroughStat): string[] {
  if (s.reached === 0) return ['到達'];
  const out: string[] = [];
  if (outside(s.avgLevelOnArrival - s.expectedLevel, ARRIVAL_BAND)) out.push('平均Lv');
  if (s.medianReplays !== null && s.medianReplays > REPLAY_MAX) out.push('遊び直し');
  return out;
}

/** 通しの負けの合計の中央値の上限（2026-12-17。「3 回くらい」から置いた値。中央値 2〜4 が目安で、4 を超えたら帯の外） */
export const LOSS_MAX = 4;
/** 負けを 0 にしたい序盤のステージ（レベル上げなしで進める） */
export const EARLY_STAGE_IDS: readonly string[] = ['stage2', 'stage3', 'stage4', 'stage5'];

/** 1 ステージの負け。クリアしたら attempts − 1、打ち切られた（cleared:false）なら試行の全部 */
export function lossesOf(run: ThroughRun): number {
  return run.cleared ? run.attempts - 1 : run.attempts;
}

export type LossStat = {
  /** 通しの数 */
  runs: number;
  /** 通しごとの負けの合計（ステージ 2〜10。ステージ 1 のチュートリアルは数えない）の中央値 */
  medianTotal: number;
  /** 通しごとのステージ 2〜5 の負けの合計の中央値 */
  medianEarly: number;
  /** 通しごとのステージ 11 以降の負けの合計の中央値 */
  medianSecond: number;
};

/** runs は通し（シード）ごとの結果 */
export function summarizeLosses(runs: ThroughRun[][]): LossStat {
  const total = runs.map((r) => r.filter((x) => !TUTORIAL_STAGE_IDS.includes(x.stageId) && !SECOND_STAGE_IDS.includes(x.stageId)).reduce((a, x) => a + lossesOf(x), 0));
  const second = runs.map((r) => r.filter((x) => SECOND_STAGE_IDS.includes(x.stageId)).reduce((a, x) => a + lossesOf(x), 0));
  const early = runs.map((r) => r.filter((x) => EARLY_STAGE_IDS.includes(x.stageId)).reduce((a, x) => a + lossesOf(x), 0));
  return { runs: runs.length, medianTotal: median(total), medianEarly: median(early), medianSecond: median(second) };
}

/** 帯の外になった項目の名前（空なら帯の中） */
export function lossVerdict(s: LossStat): string[] {
  const out: string[] = [];
  if (s.medianTotal > LOSS_MAX + EPS) out.push('前半の負け');
  if (s.medianEarly > EPS) out.push('序盤の負け');
  if (s.medianSecond > LOSS_MAX + EPS) out.push('後半の負け');
  return out;
}

/** 負けの表 */
export function formatLossTable(s: LossStat): string {
  const verdict = lossVerdict(s);
  return [
    '| 通し | 前半（ステージ 2〜10）の負け(中央値) | 序盤（ステージ 2〜5）の負け(中央値) | 後半（ステージ 11〜）の負け(中央値) | 判定 |',
    '|---|---|---|---|---|',
    `| ${s.runs} | ${s.medianTotal.toFixed(1)} | ${s.medianEarly.toFixed(1)} | ${s.medianSecond.toFixed(1)} | ${verdict.length === 0 ? '' : `帯の外(${verdict.join('・')})`} |`,
  ].join('\n');
}

/** ステージの表か通しの表（か負けの表）に、帯の外が 1 つでもあるか（--check の終了コードに使う） */
export function anyOutOfBand(stageStats: StageStat[], throughStats: ThroughStat[], loss?: LossStat): boolean {
  return stageStats.some((s) => stageVerdict(s).length > 0)
    || throughStats.some((s) => throughVerdict(s).length > 0)
    || (loss !== undefined && lossVerdict(loss).length > 0);
}

/** 通しの表 */
export function formatThroughTable(stats: ThroughStat[]): string {
  const lines = [
    '| ステージ | 想定Lv | 到達 | 着いたときの平均Lv | 遊び直し(中央値) | 10超(回) | 判定 |',
    '|---|---|---|---|---|---|---|',
  ];
  for (const s of stats) {
    const med = s.medianReplays === null ? '-' : s.medianReplays > REPLAY_CAP ? '10超' : String(s.medianReplays);
    const verdict = throughVerdict(s);
    lines.push(
      `| ${s.stageId} | ${s.expectedLevel} | ${s.reached} | ${s.avgLevelOnArrival.toFixed(1)} | ${med} | ${s.over10}`
      + ` | ${verdict.length === 0 ? '' : `帯の外(${verdict.join('・')})`} |`,
    );
  }
  return lines.join('\n');
}

export type MemberLevelSummary = {
  /** 最後のステージ（reg.stages の最後）の ID */
  stageId: string;
  /** 最後のステージに着いた通しの数 */
  reached: number;
  /** 仲間ごとの平均レベル。count はその仲間がいた通しの数。並びは最初に現れた順（partyIds の並び） */
  levels: { id: string; mean: number; count: number }[];
};

/** 最後のステージに着いた通しだけを使い、そのとき仲間ごとのレベルの平均を出す（xpRate を決めるため） */
export function summarizeMemberLevels(reg: Registry, runs: ThroughRun[][]): MemberLevelSummary {
  const stageId = reg.stages[reg.stages.length - 1]!.id;
  const reached = runs.flatMap((r) => r.filter((x) => x.stageId === stageId));
  const byId = new Map<string, number[]>();
  for (const run of reached) {
    for (const [id, lv] of Object.entries(run.levelsOnArrival)) {
      const list = byId.get(id) ?? [];
      list.push(lv);
      byId.set(id, list);
    }
  }
  return {
    stageId,
    reached: reached.length,
    levels: [...byId].map(([id, lvs]) => ({ id, mean: mean(lvs), count: lvs.length })),
  };
}

/** 仲間ごとのレベルの表。着いた通しが 0 なら 1 行の知らせ */
export function formatMemberLevelTable(reg: Registry, s: MemberLevelSummary): string {
  if (s.reached === 0) return '最後のステージに着いた通しが無い';
  const lines = ['| 仲間 | 平均Lv | 通しの数 |', '|---|---|---|'];
  for (const l of s.levels) lines.push(`| ${reg.units.get(l.id)?.name ?? l.id} | ${l.mean.toFixed(1)} | ${l.count} |`);
  return lines.join('\n');
}

/** CLI が JSON に書く生の結果 */
export type RawResults = { version: 5; stageTrials: StageTrial[]; throughRuns: ThroughRun[][] };
export const RESULTS_VERSION = 5;

const RESULTS = ['victory', 'defeat', 'timeout'];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v);

function trialProblem(t: unknown): string | null {
  if (!isObj(t)) return 'stageTrials の要素がオブジェクトでない';
  if (typeof t.stageId !== 'string') return 'stageTrials の stageId が文字列でない';
  if (!isNum(t.seed) || !isNum(t.seconds) || !isNum(t.deployed) || !isNum(t.survivors) || !isNum(t.pinched) || !isNum(t.emptySeconds) || !isNum(t.longestEmptySeconds)) return 'stageTrials の数の欄が数でない';
  if (!RESULTS.includes(t.result as string)) return 'stageTrials の result が不正';
  if (t.below !== null && !RESULTS.includes(t.below as string)) return 'stageTrials の below が不正';
  return null;
}

function runProblem(r: unknown): string | null {
  if (!isObj(r)) return 'throughRuns の要素がオブジェクトでない';
  if (typeof r.stageId !== 'string' || typeof r.cleared !== 'boolean') return 'throughRuns の stageId・cleared が不正';
  if (!isNum(r.attempts) || !isNum(r.avgLevelOnArrival)) return 'throughRuns の数の欄が数でない';
  if (!isObj(r.levelsOnArrival) || !Object.values(r.levelsOnArrival).every(isNum)) return 'throughRuns の levelsOnArrival が不正';
  if (r.replays !== null && !isNum(r.replays)) return 'throughRuns の replays が不正';
  return null;
}

/**
 * CLI が書いた JSON（複数）をつなぐ。読めない・形が違う・version が違うファイルがあれば、
 * そのファイル名を含むエラーを返す（黙って少ない数で集計しない）。ファイルの読み書きは CLI 側
 */
export function mergeResults(
  files: { name: string; text: string }[],
): { ok: true; value: { stageTrials: StageTrial[]; throughRuns: ThroughRun[][] } } | { ok: false; error: string } {
  if (files.length === 0) return { ok: false, error: '集計する JSON がありません' };
  const stageTrials: StageTrial[] = [];
  const throughRuns: ThroughRun[][] = [];
  const seen = new Set<string>();
  for (const f of files) {
    let raw: unknown;
    try {
      raw = JSON.parse(f.text);
    } catch (e) {
      return { ok: false, error: `${f.name}: JSON として読めません（${(e as Error).message}）` };
    }
    if (!isObj(raw)) return { ok: false, error: `${f.name}: 最上位がオブジェクトでない` };
    if (raw.version !== RESULTS_VERSION) return { ok: false, error: `${f.name}: version が ${RESULTS_VERSION} でない（${String(raw.version)}）` };
    if (!Array.isArray(raw.stageTrials) || !Array.isArray(raw.throughRuns)) {
      return { ok: false, error: `${f.name}: stageTrials・throughRuns が配列でない` };
    }
    for (const t of raw.stageTrials) {
      const p = trialProblem(t);
      if (p) return { ok: false, error: `${f.name}: ${p}` };
    }
    for (const run of raw.throughRuns) {
      if (!Array.isArray(run)) return { ok: false, error: `${f.name}: throughRuns の要素が配列でない` };
      for (const r of run) {
        const p = runProblem(r);
        if (p) return { ok: false, error: `${f.name}: ${p}` };
      }
    }
    for (const t of raw.stageTrials as StageTrial[]) {
      const key = `${t.stageId}:${t.seed}`;
      if (seen.has(key)) return { ok: false, error: `${f.name}: 同じステージ・シードの結果が重なっています（${t.stageId}, シード ${t.seed}）` };
      seen.add(key);
      stageTrials.push(t);
    }
    for (const run of raw.throughRuns as ThroughRun[][]) throughRuns.push(run);
  }
  return { ok: true, value: { stageTrials, throughRuns } };
}

/** 試行をステージごとに集計する（ステージの並びで、試行のあるステージだけ） */
export function statsFromTrials(reg: Registry, trials: StageTrial[]): StageStat[] {
  return reg.stages
    .filter((stage) => trials.some((t) => t.stageId === stage.id))
    .map((stage) => summarizeStage(stage, trials.filter((t) => t.stageId === stage.id)));
}
