// 会話の中身の決まり（docs/story/）を、本物の assets で確かめる
import { describe, expect, it } from 'vitest';
import { membersBefore } from '../balance/party';
import { pickStageIntro, pickStageOutro, pickVillageTalk } from '../core/dialogue';
import { isVisiting } from '../core/events';
import { cellCenter, makeGrid } from '../core/field';
import { GARUM_ITEMS, STORY_PHASES } from '../core/story';
import type { TalkContext } from '../core/story';
import { testRegistry } from '../core/testing';
import { TALK_BODY_X, TALK_FONT, TALK_MAX_LINES, TALK_PAD, TALK_WINDOW } from '../screens/shared/layout';
import { splitPages } from '../screens/shared/talk-state';
import type { StageDef } from './schema/stage';
import type { IntroLine } from './schema/stage-events';

const reg = testRegistry();
/** 新しい物語で書き終えたステージ。工程 2・3 で増やす */
const WRITTEN = ['stage1', 'stage10', 'stage11'];
const written = reg.stages.filter((s) => WRITTEN.includes(s.id));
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
  phase, members: new Set(members), items: new Set(GARUM_ITEMS.slice(0, items)),
});

describe('物語の決まり', () => {
  it('真相の前の会話に「ザルバ」が無い', () => {
    const until = reg.stages.findIndex((s) => s.id === 'stage10');
    const early = new Set(reg.stages.slice(0, until + 1).map((s) => s.id));
    const afterTruth = (line: IntroLine): boolean =>
      line.when?.garumItems === 'all' || (line.when?.phase?.every((p) => p === 'truth' || p === 'end') ?? false);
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
    for (const stage of written) {
      for (const phase of STORY_PHASES) {
        for (const members of [FIRST_FOUR, EVERYONE]) {
          for (const items of [0, 2, 3]) {
            const c = ctx(phase, members, items);
            const at = `${stage.id} ${phase} ${members.length}人 ${items}個`;
            expect(pickStageIntro(reg, stage, c).length, `intro ${at}`).toBeGreaterThan(0);
            expect(pickStageOutro(reg, stage, c).length, `outro ${at}`).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('誰が訪ねても村の会話に村人と本人の両方が出る', () => {
    expect(EVERYONE).toHaveLength(16);
    for (const stage of written) {
      for (const village of stage.villages) {
        for (const visitor of EVERYONE) {
          const members = [...membersBefore(reg, stage), ...FIRST_FOUR, visitor];
          const speakers = pickVillageTalk(reg, stage, village.id, visitor, ctx('start', members, 0)).map((l) => l.speaker);
          expect(speakers, `${stage.id} ${village.id} ${visitor}`).toContain(village.npc);
          expect(speakers, `${stage.id} ${village.id} ${visitor}`).toContain(visitor);
        }
      }
    }
  });

  it('ガルム本人が訪ねた村で、ガルムをいない人として話さない', () => {
    for (const stage of written) {
      for (const village of stage.villages) {
        const lines = pickVillageTalk(reg, stage, village.id, 'ally17', ctx('truth', EVERYONE, 3)).map((l) => l.text);
        const at = `${stage.id} ${village.id}`;
        expect(lines.join('\n'), at).not.toMatch(/ガルムさまは|砦にいる|砦は北|そんなことがあった/);
      }
    }
  });

  it('騎士団にいた仲間は、昔のガルムの話を初めて聞いたように答えない', () => {
    const stage = reg.stages.find((s) => s.id === 'stage1')!;
    for (const visitor of ['ally08', 'ally14', 'ally15']) {
      const lines = pickVillageTalk(reg, stage, 'v1', visitor, ctx('truth', EVERYONE, 3)).map((l) => l.text);
      expect(lines.join('\n'), visitor).not.toContain('そんなことがあった');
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

  it('ガルム用のアイテムは 4・6・8 にある', () => {
    expect(reg.stages.flatMap((st) => st.items.map((x) => [x.id, st.id])))
      .toEqual([['pendant', 'stage4'], ['book', 'stage6'], ['flag', 'stage8']]);
  });
});
