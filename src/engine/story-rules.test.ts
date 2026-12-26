// 会話の中身の決まり（docs/story/）を、本物の assets で確かめる
import { describe, expect, it } from 'vitest';
import { membersBefore } from '../balance/party';
import { pickItemTalk, pickStageIntro, pickStageOutro, pickVillageTalk, pickVisitTalk, visitKey } from '../core/dialogue';
import { isVisiting } from '../core/events';
import { cellCenter, makeGrid } from '../core/field';
import { GARUM_ITEMS, ITEM_IDS, STORY_PHASES, ZARUBA_ITEMS } from '../core/story';
import type { TalkContext } from '../core/story';
import { testRegistry } from '../core/testing';
import { TALK_BODY_X, TALK_FONT, TALK_MAX_LINES, TALK_PAD, TALK_WINDOW } from '../screens/shared/layout';
import { splitPages } from '../screens/shared/talk-state';
import type { StageDef } from './schema/stage';
import type { IntroLine } from './schema/stage-events';

const reg = testRegistry();
const FIRST_FOUR = reg.stages[0]!.roster;
const EVERYONE = [...reg.units.keys()];

type Where = {
  stage: StageDef; at: string; line: IntroLine;
  /** この行が属する加入の本人 */
  recruit: string | null;
  /** 同じステージの開始時の加入が済んだ後の行か（終わりの会話・村） */
  afterJoins: boolean;
};

function allLines(): Where[] {
  const out: Where[] = [];
  for (const stage of reg.stages) {
    const add = (at: string, lines: IntroLine[] | undefined, recruit: string | null, afterJoins: boolean): void => {
      lines?.forEach((line, i) => out.push({ stage, at: `${stage.id} ${at}[${i}]`, line, recruit, afterJoins }));
    };
    add('intro', stage.intro, null, false);
    add('outro', stage.outro, null, true);
    add('returnTalk', stage.returnTalk, null, false);
    for (const j of stage.joins) add('joins', j.talk, j.unitId, false);
    for (const p of stage.persuasions) add('persuasions', p.talk, p.unitId, true);
    for (const it of stage.items) {
      add(`items.${it.id}`, it.talk, null, true);
      add(`items.${it.id}.hint`, it.hint, null, false);
    }
    for (const v of stage.villages) {
      add('villages', v.talk, null, true);
      if (v.effect.type === 'recruit') add('villages.effect', v.effect.recruit.talk, v.effect.recruit.unitId, true);
    }
  }
  return out;
}

const textOf = (line: IntroLine): string => line.text ?? reg.lines.get(line.lineId!)!;

const ctx = (phase: TalkContext['phase'], members: readonly string[], items: number): TalkContext => ({
  phase, members: new Set(members), items: new Set(ITEM_IDS.slice(0, items)),
});

const stageNo = (stage: StageDef): number => Number(stage.id.slice('stage'.length));
/** 2〜9 と 12〜19。1・10・11 は依頼者が試作で決めた長さ、20 は結末 */
const middle = reg.stages.filter((s) => ![1, 10, 11, 20].includes(stageNo(s)));
/** そのステージに入れる進み具合。11 からは真相の後だけ */
const phasesOf = (stage: StageDef): readonly TalkContext['phase'][] => (stageNo(stage) > 10 ? ['truth', 'end'] : STORY_PHASES);
/** そのステージまでに必ず加わる仲間（開始の会話の時点では、同じステージの加入はまだ） */
const forcedUntil = (stage: StageDef, including: boolean): string[] =>
  reg.stages.filter((s) => stageNo(s) < stageNo(stage) || (including && s === stage)).flatMap((s) => s.joins.map((j) => j.unitId));

/** 真相の後だけに出る行 */
const afterTruth = (line: IntroLine): boolean =>
  line.when?.garumItems === 'all' || (line.when?.phase?.every((p) => p === 'truth' || p === 'end') ?? false);

describe('物語の決まり', () => {
  it('真相の前の会話に「ザルバ」が無い', () => {
    const until = reg.stages.findIndex((s) => s.id === 'stage10');
    const early = new Set(reg.stages.slice(0, until + 1).map((s) => s.id));
    const bad = allLines().filter((w) => early.has(w.stage.id) && textOf(w.line).includes('ザルバ') && !afterTruth(w.line));
    expect(bad.map((w) => w.at)).toEqual([]);
    for (const stage of reg.stages.slice(0, until + 1)) {
      for (const v of stage.villages) expect(v.text ?? '', `${stage.id} ${v.id}`).not.toContain('ザルバ');
    }
  });

  it('いない仲間は話さない', () => {
    const bad = allLines().filter(({ stage, line, recruit, afterJoins }) => {
      const who = line.speaker;
      if (who === null || !reg.units.has(who)) return false;
      const forced = reg.stages.slice(0, reg.stages.indexOf(stage)).flatMap((s) => s.joins.map((j) => j.unitId));
      return !(
        FIRST_FOUR.includes(who)
        || forced.includes(who)
        || (afterJoins && stage.joins.some((j) => j.unitId === who))
        || recruit === who
        || line.when?.member?.includes(who)
        || (line.when?.visitor?.length === 1 && line.when.visitor[0] === who)
      );
    });
    expect(bad.map((w) => `${w.at} ${w.line.speaker}`)).toEqual([]);
  });

  it('どの条件でも会話が空にならない', () => {
    for (const stage of reg.stages) {
      for (const phase of phasesOf(stage)) {
        for (const members of [FIRST_FOUR, EVERYONE]) {
          for (const items of [0, 2, 3, 5, 6]) {
            const c = ctx(phase, members, items);
            const at = `${stage.id} ${phase} ${members.length}人 ${items}個`;
            expect(pickStageIntro(reg, stage, c).length, `intro ${at}`).toBeGreaterThan(0);
            expect(pickStageOutro(reg, stage, c).length, `outro ${at}`).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  /** 戦いの途中に着いたときと、戦わずにたずねたとき */
  const WAYS = [['戦い', pickVillageTalk], ['訪問', pickVisitTalk]] as const;

  it('村の会話は誰がたずねても同じ（ガルムだけ別）。村人と仲間の両方が話す', () => {
    expect(EVERYONE).toHaveLength(16);
    for (const stage of reg.stages) {
      for (const village of stage.villages) {
        for (const phase of phasesOf(stage)) {
          for (const [way, pick] of WAYS) for (const items of [0, 3, 6]) {
            const talk = (visitor: string) => pick(reg, { ...stage, villages: [{ ...village, text: null }] }, village.id, visitor, ctx(phase, EVERYONE, items));
            const at = `${stage.id} ${village.id} ${phase} ${way}`;
            const common = talk('roran');
            for (const visitor of EVERYONE) if (visitor !== 'ally17') expect(talk(visitor), `${at} ${visitor}`).toEqual(common);
            expect(talk('ally17'), at).not.toEqual(common);
            for (const lines of [common, talk('ally17')]) {
              expect(lines.some((l) => l.speaker === village.npc), at).toBe(true);
              expect(lines.some((l) => l.speaker !== null && reg.units.has(l.speaker)), at).toBe(true);
              if (way === '訪問') expect(lines.length, at).toBeGreaterThanOrEqual(3);
              if (way === '訪問') expect(lines.length, at).toBeLessThanOrEqual(6);
            }
          }
        }
      }
    }
  });

  it('ガルム本人が訪ねた村で、ガルムをいない人として話さない', () => {
    for (const stage of reg.stages) {
      for (const village of stage.villages) {
        for (const phase of phasesOf(stage)) {
          for (const [way, pick] of WAYS) {
            const lines = pick(reg, stage, village.id, 'ally17', ctx(phase, EVERYONE, 3)).map((l) => l.text);
            expect(lines.join('\n'), `${stage.id} ${village.id} ${phase} ${way}`).not.toMatch(/ガルムさまは|砦にいる|砦は北|そんなことがあった/);
          }
        }
      }
    }
  });

  const villages = reg.stages.flatMap((stage) => stage.villages.map((village) => ({ stage, village })));

  it('村は 19 か所', () => {
    expect(villages.map(({ stage, village }) => `${stageNo(stage)}${village.id}`))
      .toEqual(['1v1', '1v2', '2v1', '3v1', '4v1', '5v1', '6v1', '7v1', '8v1', '9v1', '9v2', '11v1', '12v1', '13v1', '13v2', '14v1', '15v1', '16v1', '17v1']);
  });

  it('進み具合で村の話が変わる', () => {
    // 11 の村は、試作で決めた会話のまま
    for (const { stage, village } of villages.filter((v) => v.stage.id !== 'stage11')) {
      const phases = stageNo(stage) > 10 ? (['truth', 'end'] as const) : (['start', 'falseEnd', 'truth'] as const);
      const keys = phases.map((p) => visitKey(stage, village.id, 'gau', ctx(p, FIRST_FOUR, 0)));
      expect(new Set(keys).size, `${stage.id} ${village.id}`).toBe(phases.length);
    }
  });

  it('訪ねたときに、効果の話をしない', () => {
    for (const { stage, village } of villages.filter((v) => v.village.effect.type !== 'talk' && v.stage.id !== 'stage11')) {
      const battleOnly = village.talk.filter((l) => l.when?.visit === false).map(textOf);
      const at = `${stage.id} ${village.id}`;
      expect(battleOnly.length, at).toBeGreaterThan(0);
      for (const visitor of EVERYONE) {
        const shown = pickVisitTalk(reg, stage, village.id, visitor, ctx(phasesOf(stage)[0]!, EVERYONE, 0)).map((l) => l.text);
        expect(shown.filter((t) => battleOnly.includes(t)), at).toEqual([]);
      }
    }
  });

  it('10 の結末', () => {
    const stage = reg.stages.find((s) => s.id === 'stage10')!;
    const short = pickStageOutro(reg, stage, ctx('start', EVERYONE, 2)).map((l) => l.text);
    const all = pickStageOutro(reg, stage, ctx('start', EVERYONE, 3)).map((l) => l.text);
    expect(short.join()).not.toContain('ザルバ');
    expect(short[short.length - 1]).toContain('ゲームクリア');
    expect(all.join()).toContain('ザルバ');
    expect(all.join()).not.toContain('ゲームクリア');
  });

  it('会話と戦闘中の一言に、言葉の間の空白が無い（「！」「？」の後の全角だけ）', () => {
    const texts = [
      ...allLines().map((w) => [w.at, textOf(w.line)]),
      ...reg.stages.flatMap((s) => s.villages.map((v) => [`${s.id} ${v.id}`, v.text ?? ''])),
      ...reg.lines,
    ] as [string, string][];
    expect(texts.filter(([, t]) => / |(?<![！？])　/.test(t)).map(([at]) => at)).toEqual([]);
  });

  it('ガルムを「師匠」や、名前の無い「団長」で呼ばない（docs/story/characters.md の呼び方）', () => {
    const bad = allLines().filter((w) => /師匠|(?<!ガルム|副|騎士)団長/.test(textOf(w.line)));
    expect(bad.map((w) => w.at)).toEqual([]);
  });

  it('会話の行は 1 枠に収まる', () => {
    // 文字の幅は、全角 1 文字 = 文字の大きさで見積もる
    const size = Number(/(\d+)px/.exec(TALK_FONT)![1]);
    const measure = (t: string): number => t.length * size;
    for (const w of allLines()) {
      const width = TALK_WINDOW.w - TALK_BODY_X - TALK_PAD;
      expect(splitPages(textOf(w.line), measure, width, TALK_MAX_LINES).length, w.at).toBe(1);
    }
  });

  it('アイテムと村のマスまで、開始位置から歩いて行ける', () => {
    for (const stage of reg.stages) {
      const grid = makeGrid(stage.cell, stage.mapRows, stage.legend);
      const start = stage.placement.starts[0]!;
      const seen = new Set<number>([Math.floor(start.y / grid.cell) * grid.cols + Math.floor(start.x / grid.cell)]);
      for (const i of seen) {
        const x = i % grid.cols;
        const y = Math.floor(i / grid.cols);
        for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
          if (nx < 0 || ny < 0 || nx >= grid.cols || ny >= grid.rows) continue;
          if (grid.walkable[ny * grid.cols + nx]) seen.add(ny * grid.cols + nx);
        }
      }
      for (const item of stage.items) expect(seen.has(item.row * grid.cols + item.col), `${stage.id} ${item.id}`).toBe(true);
      for (const v of stage.villages) {
        expect([...seen].some((i) => isVisiting(grid.cell, cellCenter(grid, i), v)), `${stage.id} ${v.id}`).toBe(true);
      }
    }
  });

  it('20 の結末: ガルムにもう一度誓いを立てさせる。「許す」とは言わない', () => {
    const stage = reg.stages.find((s) => s.id === 'stage20')!;
    for (const members of [FIRST_FOUR, EVERYONE]) {
      const lines = pickStageOutro(reg, stage, ctx('truth', members, 6)).map((l) => l.text);
      expect(lines.join('')).toContain('父上のことは忘れない');
      expect(lines.join('')).toContain('僕のとなりで');
      expect(lines.join('')).toContain('誓');
      expect(lines.join('')).not.toMatch(/許[すし]/);
      expect(lines.at(-1)).toContain('ゲームクリア');
    }
  });

  it('20 の開始で、霧を破る物が足りるかどうかが分かる', () => {
    const stage = reg.stages.find((s) => s.id === 'stage20')!;
    const text = (items: number): string => pickStageIntro(reg, stage, ctx('truth', EVERYONE, items)).map((l) => l.text).join('');
    expect(text(5)).toContain('足りません');
    expect(text(6)).not.toContain('足りません');
    expect(text(6)).toContain('わしの霧が');
  });

  it('ガルム用のアイテムは 4・6・8、ザルバ用は 12・14・16 にある', () => {
    expect(reg.stages.flatMap((st) => st.items.map((x) => [x.id, st.id])))
      .toEqual([['pendant', 'stage4'], ['book', 'stage6'], ['flag', 'stage8'], ['water', 'stage12'], ['bell', 'stage14'], ['stone', 'stage16']]);
  });

  it('開始・終わりは 4〜8 行', () => {
    for (const stage of middle) {
      for (const all of [false, true]) for (const items of [0, 6]) {
        const phase = phasesOf(stage)[0]!;
        const start = ctx(phase, all ? EVERYONE : [...FIRST_FOUR, ...forcedUntil(stage, false)], items);
        const end = ctx(phase, all ? EVERYONE : [...FIRST_FOUR, ...forcedUntil(stage, true)], items);
        const intro = pickStageIntro(reg, { ...stage, joins: [] }, start).length;
        const outro = pickStageOutro(reg, stage, end).length;
        for (const [at, n] of [['intro', intro], ['outro', outro]] as const) {
          // 取り終えたアイテムの言葉が消えた開始の会話は、短くてよい
          expect(n, `${stage.id} ${at} 全員=${all} ${items}個`).toBeGreaterThanOrEqual(items === 0 ? 4 : 3);
          expect(n, `${stage.id} ${at} 全員=${all} ${items}個`).toBeLessThanOrEqual(8);
        }
      }
    }
  });

  it('加わった仲間は、その後も話す', () => {
    const recruitedAt = (id: string): number => stageNo(reg.stages.find((s) =>
      [...s.joins, ...s.persuasions].some((j) => j.unitId === id)
      || s.villages.some((v) => v.effect.type === 'recruit' && v.effect.recruit.unitId === id))!);
    for (const id of EVERYONE.filter((x) => !FIRST_FOUR.includes(x))) {
      const from = recruitedAt(id);
      const talks = reg.stages.filter((s) => stageNo(s) >= from
        && [...(stageNo(s) > from ? s.intro ?? [] : []), ...(s.outro ?? [])].some((l) => l.speaker === id));
      expect(talks.length, `${id} が話すステージの数`).toBeGreaterThanOrEqual(3);
    }
  });

  const CLUES = [
    { item: 'pendant', word: '光る', rumor: 'stage4' },
    { item: 'book', word: '本', rumor: 'stage5' },
    { item: 'flag', word: '旗', rumor: 'stage7' },
    { item: 'water', word: '水', rumor: 'stage11' },
    { item: 'bell', word: '鈴', rumor: 'stage13' },
    { item: 'stone', word: '石', rumor: 'stage15' },
  ] as const;
  /** 誰がいても出る行のうち、最初の 4 人か村人が合言葉を言う行があるか */
  const tells = (lines: IntroLine[] | undefined, word: string): boolean => (lines ?? []).some((l) =>
    l.speaker !== null && (FIRST_FOUR.includes(l.speaker) || reg.npcs.has(l.speaker))
    && textOf(l).includes(word) && !l.when?.member && !l.when?.visitor);

  it('6 つのアイテムに、仲間の言葉とはっきりした手がかり', () => {
    for (const { item, word } of CLUES) {
      const stage = reg.stages.find((s) => s.items.some((x) => x.id === item))!;
      expect(tells(stage.intro, word), `${item} 開始`).toBe(true);
      const hint = stage.items.find((x) => x.id === item)!.hint;
      expect(tells(hint, word), `${item} hint`).toBe(true);
      expect(hint.map(textOf).join(), `${item} hint`).toContain(`『${stage.name}』`);
    }
  });

  it('6 つのアイテムに、村のうわさ', () => {
    for (const { item, word, rumor } of CLUES) {
      const stage = reg.stages.find((s) => s.id === rumor)!;
      expect(stage.villages.some((v) => tells(v.talk, word)), `${item} ${rumor}`).toBe(true);
    }
  });

  it('もう持っているアイテムを、まだあるとは言わない', () => {
    const word = { pendant: /光る|光った|宝さがし/, book: /本のにおい|鼻がいい|光る本/, flag: /旗が見える|古い旗/, water: /水がきらきら|くんでも|洗い流す水|水とか/, bell: /鈴|鳴らして/, stone: /光る石|まぶしい石/ } as const;
    const where = { pendant: ['stage4', 'stage4'], book: ['stage6', 'stage5'], flag: ['stage8', 'stage7'], water: ['stage12', 'stage11'], bell: ['stage14', 'stage13'], stone: ['stage16', 'stage15'] } as const;
    for (const item of ITEM_IDS) {
      const [field, rumor] = where[item].map((id) => reg.stages.find((s) => s.id === id)!) as [StageDef, StageDef];
      for (const phase of ['start', 'falseEnd', 'truth'] as const) {
        const c: TalkContext = { phase, members: new Set(EVERYONE), items: new Set([item]) };
        const texts = [
          ...pickStageIntro(reg, field, c),
          ...pickStageOutro(reg, field, c),
          ...[rumor, field].flatMap((st) => st.villages.flatMap((v) => EVERYONE.flatMap((who) => pickVisitTalk(reg, st, v.id, who, c)))),
        ].map((l) => l.text.replaceAll('\n', ''));
        expect(texts.filter((t) => word[item].test(t)), `${item} ${phase}`).toEqual([]);
      }
    }
  });

  it('ザルバ用の 3 つがそろったときだけ、霧を破れると言う（どの順で集めても）', () => {
    for (const last of ZARUBA_ITEMS) {
      const stage = reg.stages.find((s) => s.items.some((i) => i.id === last))!;
      const talk = (items: readonly string[]): string => pickItemTalk(reg, stage, last, { ...ctx('truth', EVERYONE, 0), items: new Set(items) as TalkContext['items'] }).map((l) => l.text).join('');
      expect(talk(ZARUBA_ITEMS), last).toContain('破れます');
      expect(talk([last]), last).not.toContain('破れます');
    }
  });

  it('真相の前に、操られているとは言わない', () => {
    const bad = allLines().filter((w) => stageNo(w.stage) <= 10 && !afterTruth(w.line) && /操|あやつ/.test(textOf(w.line)));
    expect(bad.map((w) => w.at)).toEqual([]);
  });
});
