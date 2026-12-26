// balance の --json で書いた生の結果を集計し、表と合否を出す。
// 使い方: npm run balance:report -- <json>... [--check]
import { readFileSync } from 'node:fs';
import { loadRegistry } from '../src/engine/loader';
import { SKILL_EFFECT_IDS } from '../src/core/skills';
import {
  formatLossTable, summarizeLosses, formatMemberLevelTable, formatStageTable, formatThroughTable, mergeResults, summarizeMemberLevels, anyOutOfBand, statsFromTrials, summarizeThrough,
} from '../src/balance/measure';

const USAGE = '使い方: npm run balance:report -- <json>... [--check]';
const argv = process.argv.slice(2).filter((a) => a !== '--');
const check = argv.includes('--check');
const paths = argv.filter((a) => a !== '--check');
const unknownFlag = paths.find((a) => a.startsWith('--'));
if (unknownFlag || paths.length === 0) {
  console.error(`${unknownFlag ? `引数が不正です: ${unknownFlag}\n` : ''}${USAGE}`);
  process.exit(2);
}

const files: { name: string; text: string }[] = [];
for (const p of paths) {
  try {
    files.push({ name: p, text: readFileSync(p, 'utf8') });
  } catch (e) {
    console.error(`${p}: 読めません（${(e as Error).message}）`);
    process.exit(2);
  }
}
const merged = mergeResults(files);
if (!merged.ok) {
  console.error(merged.error);
  process.exit(2);
}

const r = loadRegistry(SKILL_EFFECT_IDS);
if (!r.ok) {
  console.error('assets の よみこみに しっぱい:\n' + r.errors.map((e) => `  ${e.file} ${e.path}: ${e.reason}`).join('\n'));
  process.exit(2);
}
const usedIds = [...merged.value.stageTrials.map((t) => t.stageId), ...merged.value.throughRuns.flat().map((x) => x.stageId)];
const unknown = [...new Set(usedIds)].filter((id) => !r.value.stages.some((s) => s.id === id));
if (unknown.length > 0) {
  console.error(`知らないステージ ID が結果にあります: ${unknown.join(', ')}`);
  process.exit(2);
}

const stats = statsFromTrials(r.value, merged.value.stageTrials);
const loss = merged.value.throughRuns.length > 0 ? summarizeLosses(merged.value.throughRuns) : undefined;
const throughStats = merged.value.throughRuns.length > 0 ? summarizeThrough(r.value, merged.value.throughRuns) : [];
if (stats.length > 0) console.log(formatStageTable(stats));
if (merged.value.throughRuns.length > 0) {
  console.log(`${stats.length > 0 ? '\n' : ''}${formatThroughTable(throughStats)}`);
  console.log(`\n通しの負け（ステージ 2 以降を前半と後半に分ける。クリアまでの負け・打ち切りは試行の全部）\n${formatLossTable(loss!)}`);
  const ml = summarizeMemberLevels(r.value, merged.value.throughRuns);
  console.log(`\n仲間ごとのレベル（${ml.stageId} に着いたとき）\n${formatMemberLevelTable(r.value, ml)}`);
}
if (check && anyOutOfBand(stats, throughStats, loss)) process.exit(1);
