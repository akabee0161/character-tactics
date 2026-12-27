// 会話の通し読みのページ（npm run story:page）。1 つで完結する HTML を作る。ゲームの画面からは使わない
import { GARUM_ITEMS, LAST_STAGE, TRUTH_STAGE, ZARUBA_ITEMS } from '../core/story';
import type { ItemId, StoryPhase } from '../core/story';
import { lookupSpeaker } from '../engine/registry';
import type { Registry } from '../engine/registry';
import type { StageDef } from '../engine/schema/stage';
import { VISITOR_SPEAKER } from '../engine/schema/stage-events';
import type { IntroLine, TalkWhen } from '../engine/schema/stage-events';

type Placed = { at: string; line: IntroLine };
type Section = { kind: 'main' | 'join' | 'village' | 'item' | 'hint'; title: string; note: string; lines: Placed[] };

const PHASE_LABEL: Record<StoryPhase, string> = {
  start: '初め', falseEnd: '10 をクリア（不足）', truth: '真相の後', end: '20 をクリア',
};
export const ITEM_LABEL: Record<ItemId, string> = {
  pendant: '騎士の誓いのペンダント', book: '呪いを解く書', flag: '騎士団の古い旗', water: '清めの水', bell: '霧払いの鈴', stone: '光の石',
};
const EFFECT_LABEL = { talk: '話だけ', heal: '手当て', powerUp: '攻撃力', xp: '経験値', stat: '能力', recruit: '加入' } as const;

const esc = (s: string): string =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const nameOf = (reg: Registry, id: string): string => lookupSpeaker(reg, id)?.name ?? id;

/** 行の条件を、日本語の札にする */
export function whenLabels(reg: Registry, when: TalkWhen | undefined): string[] {
  if (when === undefined) return [];
  const names = (ids: string[]): string => ids.map((id) => nameOf(reg, id)).join('・');
  const out: string[] = [];
  if (when.phase) out.push(when.phase.map((p) => PHASE_LABEL[p]).join('・'));
  if (when.member) out.push(`${names(when.member)}がいる`);
  if (when.notMember) out.push(`${names(when.notMember)}がいない`);
  if (when.notItem) out.push(`${when.notItem.map((id) => ITEM_LABEL[id]).join('・')}をまだ持っていない`);
  if (when.garumItems) out.push(when.garumItems === 'all' ? 'アイテムが 3 つそろっている' : 'アイテムが足りない');
  if (when.zarubaItems) out.push(when.zarubaItems === 'all' ? '霧を破る物が 3 つそろっている' : '霧を破る物が足りない');
  if (when.visitor) out.push(`${names(when.visitor)}がたずねた`);
  if (when.notVisitor) out.push(`${names(when.notVisitor)}以外がたずねた`);
  if (when.visit !== undefined) out.push(when.visit ? '戦わずにたずねた' : '戦いの途中だけ');
  return out;
}

const place = (stage: StageDef, at: string, lines: IntroLine[] | undefined): Placed[] =>
  (lines ?? []).map((line, i) => ({ at: `${stage.id} ${at}[${i}]`, line }));

/** 開始 → 加入 → 村 → アイテム → 説得 → 終わり */
function sectionsOf(reg: Registry | null, stage: StageDef): Section[] {
  const name = (id: string | null): string => (id === null || reg === null ? '' : nameOf(reg, id));
  return [
    { kind: 'main', title: '開始', note: '', lines: place(stage, 'intro', stage.intro) },
    ...stage.joins.map((j): Section => ({ kind: 'join', title: `加入: ${name(j.unitId)}`, note: 'まだ仲間でないとき', lines: place(stage, `joins.${j.unitId}`, j.talk) })),
    ...stage.villages.map((v): Section => ({
      kind: 'village', title: `村: ${name(v.npc)}`, note: EFFECT_LABEL[v.effect.type],
      lines: [
        ...place(stage, `villages.${v.id}`, v.talk),
        ...(v.effect.type === 'recruit' ? place(stage, `villages.${v.id}.recruit`, v.effect.recruit.talk.map((l) => ({ ...l, when: { ...l.when, visit: false } }))) : []),
        ...(v.text === null ? [] : place(stage, `villages.${v.id}.text`, [{ speaker: null, text: v.text, lineId: null, when: { visit: false } }])),
      ],
    })),
    ...stage.items.map((it): Section => ({ kind: 'item', title: `アイテム: ${ITEM_LABEL[it.id]}`, note: '', lines: place(stage, `items.${it.id}`, it.talk) })),
    ...stage.persuasions.map((p): Section => ({
      kind: 'join', title: `説得: ${name(p.unitId)}`, note: `${name(p.persuader)}が近づく`, lines: place(stage, `persuasions.${p.unitId}`, p.talk),
    })),
    { kind: 'main', title: '終わり', note: '', lines: place(stage, 'outro', stage.outro) },
  ];
}

const hintLines = (stage: StageDef): Placed[] => [
  ...stage.items.flatMap((it) => place(stage, `items.${it.id}.hint`, it.hint)),
  ...place(stage, 'returnTalk', stage.returnTalk),
];

/** そのステージの会話の行すべて */
export function linesOf(stage: StageDef): Placed[] {
  return [...sectionsOf(null, stage).flatMap((s) => s.lines), ...hintLines(stage)];
}

function lineHtml(reg: Registry, { at, line }: Placed): string {
  const text = esc(line.text ?? reg.lines.get(line.lineId ?? '') ?? '').replaceAll('{visitor}', '〔仲間〕').replaceAll('\n', '<br>');
  const chips = whenLabels(reg, line.when).map((l) => `<span class="chip">${esc(l)}</span>`).join('');
  const who = line.speaker;
  const name = who === null ? '' : who === VISITOR_SPEAKER ? 'たずねた仲間' : nameOf(reg, who);
  const face = who === null || who === VISITOR_SPEAKER ? '' : ` f-${esc(who)}`;
  return `<div class="line${who === null ? ' narration' : ''}" data-at="${esc(at)}">`
    + (who === null ? '' : `<span class="face${face}"></span>`)
    + `<div class="body">${name === '' ? '' : `<span class="name">${esc(name)}</span>`}${chips}<p>${text}</p></div></div>`;
}

function sectionHtml(reg: Registry, s: Section): string {
  if (s.lines.length === 0) return '';
  const note = s.note === '' ? '' : `<small>${esc(s.note)}</small>`;
  return `<section class="${s.kind}"><h3>${esc(s.title)}${note}</h3>${s.lines.map((l) => lineHtml(reg, l)).join('\n')}</section>`;
}

const CSS = `
:root{--bg:#f4f1ea;--panel:#fffdf8;--ink:#2a2620;--muted:#756c5e;--line:#ddd5c6;--gold:#96660d;--chip:#efe6d2;--village:#3d7a4e;--join:#2f6c9c}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#12181e;--panel:#1b242d;--ink:#f0ece1;--muted:#a5b0ba;--line:#33404c;--gold:#ffd479;--chip:#2d3944;--village:#8fd6a1;--join:#8fc3f0}}
:root[data-theme=dark]{--bg:#12181e;--panel:#1b242d;--ink:#f0ece1;--muted:#a5b0ba;--line:#33404c;--gold:#ffd479;--chip:#2d3944;--village:#8fd6a1;--join:#8fc3f0}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.7 system-ui,"Hiragino Sans","Noto Sans JP",sans-serif}
main{max-width:720px;margin:0 auto;padding:20px 16px 80px}h1{font-size:24px;margin:8px 0}h2{font-size:21px;margin:44px 0 12px;padding-top:12px;border-top:3px solid var(--gold);scroll-margin-top:56px}
nav{position:sticky;top:0;z-index:1;background:var(--bg);border-bottom:1px solid var(--line);display:flex;gap:6px;overflow-x:auto;padding:8px 16px}
nav a{flex:none;min-width:40px;padding:6px 10px;text-align:center;border-radius:8px;background:var(--panel);color:var(--ink);text-decoration:none;border:1px solid var(--line)}
section{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:12px 0}
h3{font-size:16px;margin:0 0 8px;color:var(--gold)}.village h3{color:var(--village)}.join h3{color:var(--join)}h3 small{margin-left:10px;color:var(--muted);font-weight:normal}
.line{display:flex;gap:12px;padding:8px 0;border-top:1px solid var(--line)}h3+.line{border-top:0}
.face{flex:none;width:44px;height:44px;border-radius:8px;background:var(--chip) center/cover}
.body{min-width:0}.name{font-weight:bold;font-size:14px;margin-right:8px}.chip{display:inline-block;background:var(--chip);border-radius:6px;padding:0 8px;margin:0 6px 2px 0;font-size:12px}
p{margin:0}.narration{color:var(--muted)}.narration .body{padding-left:56px}.lead{color:var(--muted)}`;

/** from〜to 番目のステージの会話を並べたページ。faces は話し手の ID → 顔の絵の URL（data URI）。無ければ顔は空の枠 */
export function storyPage(reg: Registry, from: number, to: number, faces: ReadonlyMap<string, string> = new Map()): string {
  const stages = reg.stages.slice(from - 1, to);
  const isGarum = (s: StageDef): boolean => s.id === TRUTH_STAGE || s.items.some((i) => (GARUM_ITEMS as readonly string[]).includes(i.id));
  const garumHtml = sectionHtml(reg, {
    kind: 'hint', title: '10 をアイテム不足でクリアした後の話', note: `${GARUM_ITEMS.length} つのうち足りない物の手がかりだけが出る。そろったら、10 へ戻る話が出る`,
    lines: stages.filter(isGarum).flatMap(hintLines),
  });
  const mistHtml = sectionHtml(reg, {
    kind: 'hint', title: '20 でアイテムが足りずに負けた後の話', note: `ロランとイネスの話の後に、${ZARUBA_ITEMS.length} つのうち足りない物の手がかりだけが出る`,
    lines: stages.filter((s) => !isGarum(s)).sort((a, b) => Number(b.id === LAST_STAGE) - Number(a.id === LAST_STAGE)).flatMap(hintLines),
  });
  const has = (id: string): boolean => stages.some((s) => s.id === id);
  const body = stages.map((s, i) =>
    `<h2 id="s${from + i}">${from + i}. ${esc(s.name)}</h2>${sectionsOf(reg, s).map((x) => sectionHtml(reg, x)).join('\n')}`
    + (s.id === TRUTH_STAGE ? garumHtml : s.id === LAST_STAGE ? mistHtml : '')).join('\n');
  const nav = stages.map((_, i) => `<a href="#s${from + i}">${from + i}</a>`).join('');
  const faceCss = [...faces].map(([id, url]) => `.f-${id}{background-image:url(${url})}`).join('\n');
  return `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ロランと 誓いの 騎士団 会話の通し読み（${from}〜${to}）</title><style>${CSS}
${faceCss}</style></head><body><nav>${nav}</nav><main>
<h1>会話の通し読み（ステージ ${from}〜${to}）</h1>
<p class="lead">札は、その行が出る条件です。見出しの横の説明は、その会話ぜんたいの条件や効果です。札も説明も無い行はいつも出ます。</p>
${body}${has(TRUTH_STAGE) ? '' : garumHtml}${has(LAST_STAGE) ? '' : mistHtml}
</main></body></html>
`;
}
