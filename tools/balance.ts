// ステージの難易度を測る CLI。使い方は BALANCE_USAGE（src/core/balance-args.ts）。
// 生の結果を --json で書き、tools/balance-report.ts で集計できる（GitHub Actions はこの形で並べて動かす）
import { writeFileSync } from 'node:fs';
import { loadRegistry } from '../src/engine/loader';
import { SKILL_EFFECT_IDS } from '../src/core/skills';
import { BALANCE_USAGE, parseBalanceArgs } from '../src/core/balance-args';
import {
  RESULTS_VERSION, formatStageTable, formatThroughTable, formatMemberLevelTable, formatLossTable, summarizeLosses, summarizeMemberLevels, playThrough, anyOutOfBand, statsFromTrials, summarizeThrough, trialStage,
} from '../src/core/balance-measure';
import type { StageTrial, ThroughRun } from '../src/core/balance-measure';

const r = loadRegistry(SKILL_EFFECT_IDS);
if (!r.ok) {
  console.error('assets の よみこみに しっぱい:\n' + r.errors.map((e) => `  ${e.file} ${e.path}: ${e.reason}`).join('\n'));
  process.exit(2);
}
const reg = r.value;

const parsed = parseBalanceArgs(process.argv.slice(2), reg.stages.map((s) => s.id));
if (!parsed.ok) {
  console.error(`${parsed.error}\n${BALANCE_USAGE}`);
  process.exit(2);
}
const args = parsed.value;
const seeds = Array.from({ length: args.seeds }, (_, i) => args.seedFrom + i);

const stageTrials: StageTrial[] = [];
if (!args.noStages) {
  for (const stage of reg.stages) {
    if (!args.stages.includes(stage.id)) continue;
    for (const seed of seeds) stageTrials.push(trialStage(reg, stage, seed));
  }
}
const throughRuns: ThroughRun[][] = args.through ? seeds.map((seed) => playThrough(reg, seed)) : [];

const stats = statsFromTrials(reg, stageTrials);
const throughStats = throughRuns.length > 0 ? summarizeThrough(reg, throughRuns) : [];
if (stats.length > 0) console.log(formatStageTable(stats));
if (throughRuns.length > 0) console.log(`${stats.length > 0 ? '\n' : ''}${formatThroughTable(throughStats)}`);
const loss = throughRuns.length > 0 ? summarizeLosses(throughRuns) : undefined;
if (loss) console.log(`\n通しの負け（ステージ 2 以降。クリアまでの負け・打ち切りは試行の全部）\n${formatLossTable(loss)}`);
if (throughRuns.length > 0) {
  const ml = summarizeMemberLevels(reg, throughRuns);
  console.log(`\n仲間ごとのレベル（${ml.stageId} に着いたとき）\n${formatMemberLevelTable(reg, ml)}`);
}

if (args.json !== null) {
  try {
    writeFileSync(args.json, JSON.stringify({ version: RESULTS_VERSION, stageTrials, throughRuns }));
  } catch (e) {
    console.error(`${args.json} に書けません: ${(e as Error).message}`);
    process.exit(2);
  }
}
if (args.check && anyOutOfBand(stats, throughStats, loss)) process.exit(1);
