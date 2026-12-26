import { describe, expect, it } from 'vitest';
import {
  pickDialogue, pickItemHints, pickRecruitTalk, pickStageIntro, pickStageOutro, pickVillageTalk, pickVisitTalk,
  talkKey, villageStops, visitKey,
} from './dialogue';
import { GARUM_ITEMS } from './story';
import type { TalkContext } from './story';
import type { TalkWhen } from '../engine/schema/stage-events';
import { testRegistry } from './testing';
import type { SimEvent } from './types';
import type { StageDef } from '../engine/schema/stage';

const ctx = (members: string[] = []): TalkContext => ({ phase: 'start', members: new Set(members), items: new Set() });

describe('lines', () => {
  it('すべてのセリフが 2 行いない', () => {
    const reg = testRegistry();
    for (const [id, text] of reg.lines) {
      expect(text.split('\n').length, id).toBeLessThanOrEqual(2);
    }
  });
});

describe('pickDialogue', () => {
  it('はじめての交戦でセリフが出る', () => {
    const reg = testRegistry();
    const events: SimEvent[] = [
      { type: 'engage', uid: 'p1', defId: 'gau', targetUid: 'e1', targetDefId: 'narazumono', firstMeeting: true },
    ];
    expect(pickDialogue(reg, events)).toEqual([
      {
        uid: 'p1', speaker: { side: 'ally', id: 'gau' }, lineId: 'first:gau:narazumono',
        text: reg.lines.get('first:gau:narazumono'),
      },
    ]);
  });

  it('2 回目の交戦ではセリフが出ない', () => {
    const reg = testRegistry();
    const events: SimEvent[] = [
      { type: 'engage', uid: 'p1', defId: 'gau', targetUid: 'e1', targetDefId: 'narazumono', firstMeeting: false },
    ];
    expect(pickDialogue(reg, events)).toEqual([]);
  });

  it('スキル・ピンチ・勝利・撤退のセリフが出る', () => {
    const reg = testRegistry();
    const skillReq = pickDialogue(reg, [
      { type: 'skill', uid: 'p2', defId: 'ines', skillId: 'neraiuchi', fromPos: { x: 0, y: 0 }, toPos: { x: 0, y: 0 }, aim: null, affected: [] },
    ])[0]!;
    expect(skillReq.lineId).toBe('skill:ines');
    expect(skillReq.uid).toBe('p2');
    expect(pickDialogue(reg, [{ type: 'pinch', uid: 'p3', defId: 'mist' }])[0]!.lineId).toBe('pinch:mist');
    // 喋るのは撃退した側 (byUid) であって、撃退された側 (uid: 'g1') ではない
    const fledReq = pickDialogue(reg, [
      { type: 'unitFled', uid: 'g1', defId: 'garum', byUid: 'p4', byDefId: 'gau' },
    ])[0]!;
    expect(fledReq.lineId).toBe('win:gau');
    expect(fledReq.uid).toBe('p4');
  });

  it('だれが倒したか分からない撃退ではセリフを出さない', () => {
    const reg = testRegistry();
    expect(pickDialogue(reg, [
      { type: 'unitFled', uid: 'g1', defId: 'garum', byUid: null, byDefId: null },
    ])).toEqual([]);
  });

  it('セリフの出ないイベントは無視する', () => {
    const reg = testRegistry();
    const events: SimEvent[] = [
      {
        type: 'hit', targetUid: 'p1', targetPos: { x: 0, y: 0 }, amount: 3,
        sourceUid: 'e1', sourceDefId: 'narazumono', attackKind: 'melee',
        sourcePos: { x: 10, y: 0 }, neraiuchi: false,
      },
      { type: 'bondSupport', targetUid: 'p1', targetDefId: 'roran', supporterUids: ['p2'], pos: { x: 0, y: 0 } },
      { type: 'unitDefeated', uid: 'e1', defId: 'narazumono', byUid: 'p4', byDefId: 'gau', pos: { x: 0, y: 0 } },
    ];
    expect(pickDialogue(reg, events)).toEqual([]);
  });

  it('複数同時なら 優先度順（いんねん → はじめまして → スキル → ピンチ → 勝利）', () => {
    const reg = testRegistry();
    const events: SimEvent[] = [
      { type: 'pinch', uid: 'p3', defId: 'mist' },
      { type: 'skill', uid: 'p4', defId: 'gau', skillId: 'kakenukeru', fromPos: { x: 0, y: 0 }, toPos: { x: 0, y: 0 }, aim: null, affected: [] },
      { type: 'engage', uid: 'p3', defId: 'mist', targetUid: 'e1', targetDefId: 'narazumono', firstMeeting: true },
      { type: 'engage', uid: 'p2', defId: 'ines', targetUid: 'g1', targetDefId: 'garum', firstMeeting: true },
      { type: 'unitFled', uid: 'g1', defId: 'garum', byUid: 'p4', byDefId: 'gau' },
    ];
    expect(pickDialogue(reg, events).map((d) => d.lineId)).toEqual([
      'rival:ines:garum',
      'first:mist:narazumono',
      'skill:gau',
      'pinch:mist',
      'win:gau',
    ]);
  });
});

describe('しょそうぐうの セリフ', () => {
  const reg = testRegistry();
  const engage = (defId: string, targetDefId: string) => ({
    type: 'engage' as const, uid: 'p1', defId, targetUid: 'e1', targetDefId, firstMeeting: true,
  });

  it('rival: が あれば そちらを つかう', () => {
    expect(pickDialogue(reg, [engage('roran', 'garum')]).map((d) => d.lineId))
      .toEqual(['rival:roran:garum']);
  });

  it('rival: が なければ first: に おちる', () => {
    expect(pickDialogue(reg, [engage('mist', 'garum')]).map((d) => d.lineId))
      .toEqual(['first:mist:garum']);
  });

  it('どちらも なければ なにも でない', () => {
    expect(pickDialogue(reg, [engage('roran', 'yuurei')])).toEqual([]);
  });

  it('rival は first より さきに でる', () => {
    const got = pickDialogue(reg, [engage('mist', 'garum'), engage('roran', 'garum')]);
    expect(got.map((d) => d.lineId)).toEqual(['rival:roran:garum', 'first:mist:garum']);
  });

  it('firstMeeting でなければ でない', () => {
    expect(pickDialogue(reg, [{ ...engage('roran', 'garum'), firstMeeting: false }])).toEqual([]);
  });
});

const st = { maxHp: 30, power: 6, guard: 5, resist: 2, speed: 60 };
const lvEv = (uid: string, defId: string) => ({ type: 'levelUp' as const, uid, defId, fromLevel: 1, level: 2, before: st, after: st });

describe('levelUp の トリガ', () => {
  it('レベルアップで セリフが でる', () => {
    const reg = testRegistry();
    const got = pickDialogue(reg, [lvEv('p1', 'roran')]);
    expect(got.map((d) => d.lineId)).toEqual(['levelup:roran']);
  });

  it('セリフが ない ユニットなら なにも でない', () => {
    const reg = testRegistry();
    expect(pickDialogue(reg, [lvEv('e1', 'garum')])).toEqual([]);
  });

  it('ゆうせん じゅんは skill の あと、pinch の まえ', () => {
    const reg = testRegistry();
    const got = pickDialogue(reg, [
      { type: 'pinch', uid: 'p1', defId: 'roran' },
      lvEv('p1', 'roran'),
      { type: 'skill', uid: 'p1', defId: 'roran', skillId: 'funbaru', fromPos: { x: 0, y: 0 }, toPos: { x: 0, y: 0 }, aim: null, affected: [] },
    ]);
    expect(got.map((d) => d.lineId)).toEqual(['skill:roran', 'levelup:roran', 'pinch:roran']);
  });
});

describe('pickStageIntro', () => {
  const reg = testRegistry();

  it('lineId を ひいて text に する', () => {
    const stage = { intro: [{ speaker: 'roran', text: null, lineId: 'stage:stage1:roran' }] } as unknown as StageDef;
    const r = pickStageIntro(reg, stage, ctx());
    expect(r).toHaveLength(1);
    expect(r[0]!.speaker).toBe('roran');
    expect(r[0]!.text).toBe(reg.lines.get('stage:stage1:roran'));
  });

  it('text の ちょくがきを そのまま つかう', () => {
    const stage = { intro: [{ speaker: 'gau', text: 'いくぞー', lineId: null }] } as unknown as StageDef;
    expect(pickStageIntro(reg, stage, ctx())).toEqual([{ speaker: 'gau', text: 'いくぞー' }]);
  });

  it('speaker が null なら 地の文に なる', () => {
    const stage = { intro: [{ speaker: null, text: 'しずかだ。', lineId: null }] } as unknown as StageDef;
    expect(pickStageIntro(reg, stage, ctx())).toEqual([{ speaker: null, text: 'しずかだ。' }]);
  });

  it('intro が なければ からの はいれつ', () => {
    expect(pickStageIntro(reg, {} as unknown as StageDef, ctx())).toEqual([]);
  });
});

describe('加入の会話', () => {
  const reg = testRegistry();
  const join = { unitId: 'gau', level: 1, talk: [{ speaker: 'gau', text: 'おれも {gau} だ', lineId: null }] };
  const stage = {
    intro: [{ speaker: null, text: 'はじまり', lineId: null }], joins: [join],
  } as unknown as StageDef;

  it('開始時の加入の会話が intro の後に続く', () => {
    expect(pickStageIntro(reg, stage, ctx())).toEqual([
      { speaker: null, text: 'はじまり' },
      { speaker: 'gau', text: 'おれも {gau} だ' },
    ]);
  });

  it('加入済みなら続かない', () => {
    expect(pickStageIntro(reg, stage, ctx(["gau"]))).toEqual([{ speaker: null, text: 'はじまり' }]);
  });

  it('加入の会話の {id} が名前になっている', () => {
    for (const st of reg.stages) {
      const villages = st.villages.flatMap((v) => (v.effect.type === 'recruit' ? [v.effect.recruit] : []));
      for (const r of [...st.joins, ...st.persuasions, ...villages]) {
        for (const l of pickRecruitTalk(reg, r, ctx())) expect(l.text, `${st.id}/${r.unitId}`).not.toMatch(/\{[^}]*\}/);
      }
    }
  });

  it('pickRecruitTalk は talk の行を返す', () => {
    expect(pickRecruitTalk(reg, join, ctx())).toEqual([{ speaker: 'gau', text: 'おれも {gau} だ' }]);
  });
});

describe('pickStageOutro', () => {
  it('outro を じゅんばんどおり かえす', () => {
    const reg = testRegistry();
    const stage = { ...reg.stages[0]!, outro: [
      { speaker: null, text: 'ちのぶん', lineId: null },
      { speaker: 'roran', text: 'やったね', lineId: null },
    ] };
    expect(pickStageOutro(reg, stage, ctx())).toEqual([
      { speaker: null, text: 'ちのぶん' },
      { speaker: 'roran', text: 'やったね' },
    ]);
  });

  it('outro が なければ からの はいれつ', () => {
    const reg = testRegistry();
    expect(pickStageOutro(reg, { ...reg.stages[0]!, outro: undefined }, ctx())).toEqual([]);
  });
});

describe('village', () => {
  it('村のセリフ（fresh でない）は一番先に出る', () => {
    const reg = testRegistry();
    const events: SimEvent[] = [
      { type: 'skill', uid: 'p2', defId: 'ines', skillId: 'neraiuchi', fromPos: { x: 0, y: 0 }, toPos: { x: 0, y: 0 }, aim: null, affected: [] },
      { type: 'villageVisited', uid: 'p1', defId: 'gau', villageId: 'v1', text: 'むらだ', fresh: false },
    ];
    const out = pickDialogue(reg, events);
    expect(out[0]).toEqual({
      uid: 'p1', speaker: { side: 'ally', id: 'gau' }, lineId: 'village:v1', text: 'むらだ',
    });
  });
});

describe('仲間が倒れたときのセリフ', () => {
  it('仲間が倒れたときのセリフはセリフ欄に出さない（帯で出す）', () => {
    const reg = testRegistry();
    expect(pickDialogue(reg, [{ type: 'unitRetired', uid: 'p1', defId: 'roran' }])).toEqual([]);
  });
});

describe('pickVillageTalk と villageStops', () => {
  const reg = testRegistry();
  const talk = [
    { speaker: 'npc01', text: 'ようこそ', lineId: null },
    { speaker: '$visitor', text: '{visitor}です。よろしく', lineId: null },
  ];
  const stageWith = (village: Partial<StageDef['villages'][number]>): StageDef => ({
    ...reg.stages[0]!,
    villages: [{ id: 'v1', col: 0, row: 0, text: '{visitor}の HPが 回復した！', npc: 'npc01', talk, effect: { type: 'heal' }, ...village }],
  });

  it('pickVillageTalk は村人の行・訪れた仲間の行・何が起きたかの行の順', () => {
    const lines = pickVillageTalk(reg, stageWith({}), 'v1', 'gau', ctx());
    expect(lines).toEqual([
      { speaker: 'npc01', text: 'ようこそ' },
      { speaker: 'gau', text: 'ガウです。よろしく' },
      { speaker: null, text: 'ガウの HPが 回復した！' },
    ]);
  });

  it('recruit の村は村人の行の後に加入の会話', () => {
    const recruit = { unitId: 'ally05', level: 1, talk: [{ speaker: 'ally05', text: '連れて いって', lineId: null }] };
    const lines = pickVillageTalk(reg, stageWith({ text: null, effect: { type: 'recruit', recruit } }), 'v1', 'gau', ctx());
    expect(lines).toEqual([
      { speaker: 'npc01', text: 'ようこそ' },
      { speaker: 'gau', text: 'ガウです。よろしく' },
      { speaker: 'ally05', text: '連れて いって' },
    ]);
  });

  it('talk の無い村は何が起きたかの行だけ', () => {
    const lines = pickVillageTalk(reg, stageWith({ talk: [], npc: null }), 'v1', 'gau', ctx());
    expect(lines).toEqual([{ speaker: null, text: 'ガウの HPが 回復した！' }]);
  });

  it('fresh な村の出来事はセリフ欄に出さない', () => {
    const ev = { type: 'villageVisited', uid: 'p1', defId: 'gau', villageId: 'v1', text: 'むらだ', fresh: true } as const;
    expect(villageStops(ev)).toBe(true);
    expect(pickDialogue(reg, [ev])).toEqual([]);
  });

  it('fresh でない村の出来事はセリフ欄に出す', () => {
    const ev = { type: 'villageVisited', uid: 'p1', defId: 'gau', villageId: 'v1', text: '村の人が手をふっている', fresh: false } as const;
    expect(villageStops(ev)).toBe(false);
    expect(pickDialogue(reg, [ev])[0]).toMatchObject({ lineId: 'village:v1', text: '村の人が手をふっている' });
  });
});

describe('pickVillageTalk の名前の差し込み', () => {
  it('訪れた仲間の名前に $& などが含まれても、そのまま差し込む', () => {
    const reg = testRegistry();
    const gau = reg.units.get('gau')!;
    const original = gau.name;
    gau.name = "ガ$&ウ$'";
    try {
      const stage: StageDef = {
        ...reg.stages[0]!,
        villages: [{ id: 'v1', col: 0, row: 0, text: '{visitor}が 休んだ', npc: null, talk: [], effect: { type: 'heal' } }],
      };
      expect(pickVillageTalk(reg, stage, 'v1', 'gau', ctx())).toEqual([{ speaker: null, text: "ガ$&ウ$'が 休んだ" }]);
    } finally {
      gau.name = original;
    }
  });
});

describe('会話の条件と talkKey', () => {
  const reg = testRegistry();
  const line = (text: string, when?: TalkWhen) => ({ speaker: null, text, lineId: null, ...(when ? { when } : {}) });
  const branching = {
    id: 's2', joins: [], outro: [line('共通'), line('不足', { garumItems: 'short' }), line('そろった', { garumItems: 'all' })],
  } as unknown as StageDef;
  const all = { ...ctx(), items: new Set(GARUM_ITEMS) };

  it('合う行だけを出す', () => {
    expect(pickStageOutro(reg, branching, ctx()).map((l) => l.text)).toEqual(['共通', '不足']);
    expect(pickStageOutro(reg, branching, all).map((l) => l.text)).toEqual(['共通', 'そろった']);
  });

  it('出る行が違えば talkKey が違い、条件の無い会話は番号が付かない', () => {
    const plain = { id: 's1', joins: [], intro: [line('あ')] } as unknown as StageDef;
    expect(talkKey(plain, 'intro', ctx())).toBe('s1/intro');
    expect(talkKey(branching, 'outro', ctx())).toBe('s2/outro:0,1');
    expect(talkKey(branching, 'outro', all)).toBe('s2/outro:0,2');
  });
});

describe('足りないアイテムの手がかり', () => {
  const having = (...items: string[]): TalkContext => ({ ...ctx(), phase: 'falseEnd', items: new Set(items) });
  const stagesIn = (c: TalkContext, only?: 'pendant' | 'book' | 'flag'): string[] =>
    pickItemHints(testRegistry(), c, only).map((l) => /『(.+?)』/.exec(l.text)?.[1] ?? '');

  it('足りない分だけ、決まった順に出る', () => {
    expect(stagesIn(having())).toEqual(['森の細道', '魔導士の塔', '夜の野営地']);
    expect(stagesIn(having('book'))).toEqual(['森の細道', '夜の野営地']);
    expect(stagesIn(having('pendant', 'book', 'flag'))).toEqual([]);
  });

  it('1 つだけ選べる。持っている物を選んだら空', () => {
    expect(stagesIn(having('book'), 'flag')).toEqual(['夜の野営地']);
    expect(stagesIn(having('book'), 'book')).toEqual([]);
  });
});

describe('村をたずねる会話', () => {
  const reg = testRegistry();
  const stage = (id: string): StageDef => reg.stages.find((s) => s.id === id)!;

  it('訪ねた会話に、効果の文と加入の会話が続かない', () => {
    for (const id of ['stage3', 'stage4']) {
      const s = stage(id);
      const lines = pickVisitTalk(reg, s, 'v1', 'gau', ctx(['gau']));
      expect(lines.length, id).toBeGreaterThan(0);
      expect(lines.every((l) => l.speaker !== null && l.speaker !== 'ally07'), id).toBe(true);
      expect(lines.map((l) => l.text).join(), id).not.toContain('回復した');
    }
    expect(pickVisitTalk(reg, stage('stage4'), 'nothing', 'gau', ctx())).toEqual([]);
  });

  const talk = [
    { speaker: 'npc01', text: 'a', lineId: null },
    { speaker: 'npc01', text: 'b', lineId: null, when: { visitor: ['roran'] } },
    { speaker: 'npc01', text: 'c', lineId: null, when: { visit: false } },
    { speaker: 'npc01', text: 'd', lineId: null, when: { visit: true } },
    { speaker: 'npc01', text: 'e', lineId: null, when: { phase: ['truth' as const] } },
  ];
  const own: StageDef = {
    ...stage('stage1'), villages: [{ id: 'v1', col: 0, row: 0, text: 't', npc: 'npc01', talk, effect: { type: 'talk' } }],
  };

  it('visit の行は、訪ねたときと戦いの途中で入れ替わる', () => {
    expect(pickVisitTalk(reg, own, 'v1', 'gau', ctx()).map((l) => l.text)).toEqual(['a', 'd']);
    expect(pickVillageTalk(reg, own, 'v1', 'gau', ctx()).map((l) => l.text)).toEqual(['a', 'c', 't']);
  });

  it('同じ会話になる仲間どうしは鍵が同じで、進み具合が変わると鍵が変わる', () => {
    expect(visitKey(own, 'v1', 'gau', ctx())).toBe('stage1/v1:0,3');
    expect(visitKey(own, 'v1', 'ines', ctx())).toBe('stage1/v1:0,3');
    expect(visitKey(own, 'v1', 'roran', ctx())).toBe('stage1/v1:0,1,3');
    expect(visitKey(own, 'v1', 'gau', { ...ctx(), phase: 'truth' })).toBe('stage1/v1:0,3,4');
  });
});
