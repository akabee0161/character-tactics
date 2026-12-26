// 会話の通し読みのページを書き出す。使い方: npm run story:page -- [--from 1] [--to 20] [--out out/story.html]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { SKILL_EFFECT_IDS } from '../src/core/skills';
import { storyPage } from '../src/dev/story-page';
import { loadRegistry } from '../src/engine/loader';

const USAGE = '使い方: npm run story:page -- [--from 1] [--to 20] [--out out/story.html]';

function die(message: string): never {
  console.error(message);
  process.exit(2);
}

const opts: Record<string, string> = {};
const argv = process.argv.slice(2).filter((a) => a !== '--');
for (let i = 0; i < argv.length; i += 2) {
  const key = argv[i]!;
  const value = argv[i + 1];
  if (!['--from', '--to', '--out'].includes(key) || value === undefined || value.startsWith('--')) die(`引数が不正です: ${key}\n${USAGE}`);
  opts[key.slice(2)] = value;
}

const r = loadRegistry(SKILL_EFFECT_IDS);
if (!r.ok) die('assets の読み込みに失敗:\n' + r.errors.map((e) => `  ${e.file} ${e.path}: ${e.reason}`).join('\n'));
const reg = r.value;
const from = Number(opts.from ?? 1);
const to = Number(opts.to ?? reg.stages.length);
if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to > reg.stages.length || from > to) {
  die(`--from・--to は 1〜${reg.stages.length} の整数で、from は to 以下にしてください\n${USAGE}`);
}

const faces = new Map<string, string>();
for (const def of [...reg.units.values(), ...reg.enemies.values(), ...reg.npcs.values()]) {
  const name = def.sprites.faceSmall ?? def.sprites.face;
  if (name !== null) faces.set(def.id, `data:image/png;base64,${readFileSync(`assets/images/${name}`).toString('base64')}`);
}
const out = opts.out ?? 'out/story.html';
// 話さない敵の顔は入れない（ページを小さくするため）
const plain = storyPage(reg, from, to);
const used = new Map([...faces].filter(([id]) => plain.includes(` f-${id}"`)));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, storyPage(reg, from, to, used));
console.log(`${out} に書き出しました（ステージ ${from}〜${to}、顔 ${used.size} 人）`);
