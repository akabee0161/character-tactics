import { describe, expect, it } from 'vitest';
import { applyStageClear, canSkipIntro, canVisit, hintedItems, isStageUnlocked, keyItems, markTalkRead, showsKeyItems, storyPhase, talkContextOf, visibleStageCount, visitCaller, visitUnread } from './progression';
import { visitKey } from '../core/dialogue';
import { applyXp } from '../core/progress';
import { newSave } from './save';
import type { SaveData } from './save';
import { beginBattle, createBattleState } from '../core/state';
import { testRegistry } from '../core/testing';
import type { Registry } from '../engine/registry';
import type { BattleState, CharProgress } from '../core/types';

type UnitOver = { level: number; xp: number; retired?: boolean };
type BattleOver = {
  units?: Partial<Record<string, UnitOver>>;
  /** 戦闘の時計（秒）。既定は 30 */
  time?: number;
};

/**
 * applyStageClear が読む units(player 分の level/xp)だけを持った簡易な BattleState。
 * クリアボーナスの対象外にするため、retired を明示しない限りは退場済み扱いにする
 * （このヘルパを使う既存テストは書き戻しの検証で、クリアボーナスの計算対象ではないため）
 */
const battleWith = (over: BattleOver = {}): BattleState => {
  const units = Object.entries(over.units ?? {}).map(([defId, p]) => ({
    side: 'player' as const,
    defId,
    level: p!.level,
    xp: p!.xp,
    retired: p!.retired ?? true,
    statBonus: { maxHp: 0, power: 0, guard: 0, speed: 0 },
  }));
  return { units, joined: [], benchedRecruits: [], claimed: [], itemsFound: [], time: over.time ?? 30 } as unknown as BattleState;
};

/** クリアボーナスのテスト用に、実際の Unit(retired: false がデフォルト)を持つ BattleState を組む */
function freshBattle(reg: Registry): BattleState {
  const stage = reg.stages[0]!;
  const progress: Record<string, CharProgress> = {};
  for (const id of reg.units.keys()) progress[id] = { level: 1, xp: 0 };
  const state = createBattleState(reg, stage, { units: progress, members: [], claimed: [] }, 1);
  beginBattle(state);
  return state;
}

describe('isStageUnlocked', () => {
  const reg = testRegistry();

  it('さいしょの ステージは いつでも あいている', () => {
    expect(isStageUnlocked(reg, { ...newSave(reg), clearedStageIds: [] }, 0)).toBe(true);
  });

  it('1つ まえを クリアしていれば あく', () => {
    const save = { ...newSave(reg), clearedStageIds: ['stage1'] };
    expect(isStageUnlocked(reg, save, 1)).toBe(true);
  });

  it('1つ まえを クリアしていなければ あかない', () => {
    expect(isStageUnlocked(reg, newSave(reg), 1)).toBe(false);
  });

  it('とびこえた さきは あかない', () => {
    const save = { ...newSave(reg), clearedStageIds: ['stage1'] };
    expect(isStageUnlocked(reg, save, 2)).toBe(false);
  });

  it('はんいがいは false', () => {
    expect(isStageUnlocked(reg, newSave(reg), -1)).toBe(false);
    expect(isStageUnlocked(reg, newSave(reg), 99)).toBe(false);
  });
});

describe('applyStageClear の倒れた仲間の記録（守り切る）', () => {
  const reg = testRegistry();
  const survive = reg.stages.find((st) => st.victory.type === 'survive')!;
  const reach = reg.stages.find((st) => st.victory.type === 'reach')!;
  /** 仲間 n 人が倒れた（retired）戦闘。うち 1 人は戦闘中に加わった仲間（joined に入れる） */
  const fallenBattle = (n: number): BattleState => {
    const ids = ['roran', 'ally05', 'ally16', 'ally07', 'ally09'];
    const units: Record<string, UnitOver> = {};
    ids.forEach((id, i) => { units[id] = { level: 5, xp: 0, retired: i < n }; });
    const b = battleWith({ units });
    (b as unknown as { joined: string[] }).joined = n > 0 ? ['ally05'] : [];
    return b;
  };

  it('倒れた人数を数え（加わった仲間も含む）、初めてなら記録する', () => {
    const r = applyStageClear(reg, newSave(reg), survive.id, fallenBattle(2));
    expect(r.clear.fallen).toBe(2);
    expect(r.save.bestFallen[survive.id]).toBe(2);
    expect(r.clear.isFallenRecord).toBe(true);
    expect(r.clear.prevBestFallen).toBeNull();
  });
  it('前より悪い回は記録を書き換えない', () => {
    const save = { ...newSave(reg), bestFallen: { [survive.id]: 1 } };
    const r = applyStageClear(reg, save, survive.id, fallenBattle(2));
    expect(r.clear.fallen).toBe(2);
    expect(r.clear.bestFallen).toBe(1);
    expect(r.save.bestFallen[survive.id]).toBe(1);
    expect(r.clear.isFallenRecord).toBe(false);
  });
  it('前よりよい回は 0 人でも更新する', () => {
    const save = { ...newSave(reg), bestFallen: { [survive.id]: 2 } };
    const r = applyStageClear(reg, save, survive.id, fallenBattle(0));
    expect(r.save.bestFallen[survive.id]).toBe(0);
    expect(r.clear.isFallenRecord).toBe(true);
    expect(r.clear.prevBestFallen).toBe(2);
  });
  it('3 人以上でも記録は残る（評価は画面側で なし）', () => {
    const r = applyStageClear(reg, newSave(reg), survive.id, fallenBattle(4));
    expect(r.save.bestFallen[survive.id]).toBe(4);
  });
  it('守り切る以外のステージでは bestFallen を書かず、時間の記録は今までどおり', () => {
    const r = applyStageClear(reg, newSave(reg), reach.id, fallenBattle(2));
    expect(r.save.bestFallen).toEqual({});
    expect(r.clear.bestFallen).toBeNull();
    expect(r.clear.isFallenRecord).toBe(false);
    expect(r.save.bestTimes[reach.id]).toBe(30);
  });
});

describe('applyStageClear', () => {
  const reg = testRegistry();

  it('クリア済みステージ id が増える', () => {
    const r = applyStageClear(reg, newSave(reg), 'stage1', battleWith());
    expect(r.save.clearedStageIds).toEqual(['stage1']);
  });

  it('すでにクリア済みのステージを遊び直しても増えない', () => {
    const save = { ...newSave(reg), clearedStageIds: ['stage1', 'stage2', 'stage10'] };
    const r = applyStageClear(reg, save, 'stage1', battleWith());
    expect(r.save.clearedStageIds).toEqual(['stage1', 'stage2', 'stage10']);
  });

  it('ステージちゅうに かくていした level / xp が そのまま save.units へ 書き戻される', () => {
    const battle = battleWith({ units: { roran: { level: 2, xp: 5 }, mist: { level: 1, xp: 20 } } });
    const r = applyStageClear(reg, newSave(reg), 'stage1', battle);
    expect(r.save.units.roran).toEqual({ level: 2, xp: 5 });
    expect(r.save.units.mist).toEqual({ level: 1, xp: 20 });
  });

  it('ステージちゅうに レベルが あがっていれば leveledUp が true になる', () => {
    const battle = battleWith({ units: { ines: { level: 2, xp: 0 } } });
    const r = applyStageClear(reg, newSave(reg), 'stage1', battle);
    const ines = r.gains.find((g) => g.id === 'ines')!;
    expect(ines.after).toEqual({ level: 2, xp: 0 });
    expect(ines.leveledUp).toBe(true);
    expect(r.save.units.ines).toEqual({ level: 2, xp: 0 });
  });

  it('レベルが かわっていなければ leveledUp は false', () => {
    const battle = battleWith({ units: { gau: { level: 1, xp: 12 } } });
    const r = applyStageClear(reg, newSave(reg), 'stage1', battle);
    const gau = r.gains.find((g) => g.id === 'gau')!;
    expect(gau.after).toEqual({ level: 1, xp: 12 });
    expect(gau.leveledUp).toBe(false);
  });

  it('たたかいに 参加しなかった キャラは save.units が そのまま', () => {
    const save = { ...newSave(reg), units: { ...newSave(reg).units, mist: { level: 3, xp: 7 } } };
    const battle = battleWith({ units: { roran: { level: 2, xp: 0 } } });
    const r = applyStageClear(reg, save, 'stage1', battle);
    expect(r.save.units.mist).toEqual({ level: 3, xp: 7 });
    expect(r.gains.find((g) => g.id === 'mist')).toBeUndefined();
  });

  it('元のセーブを書き換えない', () => {
    const save = newSave(reg);
    applyStageClear(reg, save, 'stage1', battleWith({ units: { roran: { level: 4, xp: 3 } } }));
    expect(save.clearedStageIds).toEqual([]);
    expect(save.units.roran).toEqual({ level: 1, xp: 0 });
  });
});

describe('applyStageClear: クリアボーナス', () => {
  it('退場していない味方に clearXp が入る', () => {
    const reg = testRegistry();
    const state = freshBattle(reg);
    const roran = state.units.find((u) => u.defId === 'roran')!;
    const r = applyStageClear(reg, newSave(reg), state.stage.id, state);
    const expected = applyXp({ level: 1, xp: 0 }, reg.growth.clearXp, reg.growth);
    expect(r.save.units.roran).toEqual(expected);
    expect(roran.retired).toBe(false);
  });

  it('退場した味方には入らない', () => {
    const reg = testRegistry();
    const state = freshBattle(reg);
    const gau = state.units.find((u) => u.defId === 'gau')!;
    gau.retired = true;
    const r = applyStageClear(reg, newSave(reg), state.stage.id, state);
    expect(r.save.units.gau!.xp).toBe(0);
  });

  it('生存していて既に進行がある味方には、確定済みの進行にクリアボーナスが上乗せされる', () => {
    const reg = testRegistry();
    const state = freshBattle(reg);
    const roran = state.units.find((u) => u.defId === 'roran')!;
    roran.level = 2;
    roran.xp = 5; // 戦闘中に確定した想定の level / xp
    expect(roran.retired).toBe(false);

    const r = applyStageClear(reg, newSave(reg), state.stage.id, state);

    const expected = applyXp({ level: 2, xp: 5 }, reg.growth.clearXp, reg.growth);
    expect(r.save.units.roran).toEqual(expected);
  });
});

describe('読んだ会話の記録', () => {
  const reg = testRegistry();

  it('記録すると増え、同じ鍵なら同じ参照を返し、元は書き換えない', () => {
    const before = newSave(reg);
    const once = markTalkRead(before, 'stage1/intro');
    expect(once.readTalks).toEqual(['stage1/intro']);
    expect(markTalkRead(once, 'stage1/intro')).toBe(once);
    expect(before.readTalks).toEqual([]);
  });

  it('会話の状況は、最初の 4 人・仲間・この戦闘で加わった仲間と、進み具合とアイテム', () => {
    const c = talkContextOf(reg, { ...newSave(reg), members: ['ally05'], items: ['book'] }, ['ally06']);
    expect([...c.members].sort()).toEqual(['ally05', 'ally06', 'gau', 'ines', 'mist', 'roran']);
    expect([...c.items]).toEqual(['book']);
    expect(c.phase).toBe('start');
  });
});

describe('applyStageClear: 加入と印と上乗せ', () => {
  it('クリアで加入と印と上乗せが残る', () => {
    const reg = testRegistry();
    const state = freshBattle(reg);
    state.joined = ['ally05'];
    state.claimed = ['village:v1'];
    const roran = state.units.find((u) => u.defId === 'roran')!;
    roran.statBonus = { maxHp: 3, power: 0, guard: 1, speed: 0, resist: 0 };
    const r = applyStageClear(reg, newSave(reg), state.stage.id, state);
    expect(r.save.members).toEqual(['ally05']);
    expect(r.save.claimed).toEqual(['village:v1']);
    expect(r.save.units.roran!.bonus).toEqual({ maxHp: 3, power: 0, guard: 1, speed: 0, resist: 0 });
    expect(r.save.units.ines!.bonus).toBeUndefined();
  });

  it('場に出なかった仲間は、加わったときのレベルで units に残る', () => {
    const reg = testRegistry();
    const state = freshBattle(reg);
    state.joined = ['ally06'];
    state.benchedRecruits = [{ defId: 'ally06', level: 4 }];
    const r = applyStageClear(reg, newSave(reg), state.stage.id, state);
    expect(r.save.members).toEqual(['ally06']);
    expect(r.save.units.ally06).toEqual({ level: 4, xp: 0 });
  });

  it('場に出なかった仲間にも、加入の表示（joined の XpGain）が出る。先頭に並ぶ', () => {
    const reg = testRegistry();
    const state = freshBattle(reg);
    state.joined = ['ally06'];
    state.benchedRecruits = [{ defId: 'ally06', level: 4 }];
    const r = applyStageClear(reg, newSave(reg), state.stage.id, state);
    const g = r.gains.find((x) => x.id === 'ally06')!;
    expect(g).toEqual({ id: 'ally06', before: { level: 4, xp: 0 }, after: { level: 4, xp: 0 }, leveledUp: false, joined: true });
    expect(r.gains[0]!.id).toBe('ally06');
    // 場の味方の分はそのまま残る
    expect(r.gains.length).toBe(state.units.filter((u) => u.side === 'player').length + 1);
  });

  it('2 回クリアしても members が重ならない', () => {
    const reg = testRegistry();
    const state = freshBattle(reg);
    state.joined = ['ally05'];
    state.claimed = ['village:v1'];
    const first = applyStageClear(reg, newSave(reg), state.stage.id, state);
    const second = applyStageClear(reg, first.save, state.stage.id, state);
    expect(second.save.members).toEqual(['ally05']);
    expect(second.save.claimed).toEqual(['village:v1']);
  });

  it('XpGain の joined は battle.joined の仲間だけ true', () => {
    const reg = testRegistry();
    const state = freshBattle(reg);
    state.joined = ['gau'];
    const r = applyStageClear(reg, newSave(reg), state.stage.id, state);
    expect(r.gains.find((g) => g.id === 'gau')!.joined).toBe(true);
    expect(r.gains.find((g) => g.id === 'roran')!.joined).toBe(false);
  });
});

describe('canSkipIntro', () => {
  const reg = testRegistry();
  const base = reg.stages[0]!;
  const join = { unitId: 'ally05', level: 1, talk: [] };
  const stage = { ...base, joins: [join] };

  it('既読でも、開始時の加入の会話が未読（まだ仲間でない）なら飛ばせない', () => {
    const s = markTalkRead(newSave(reg), `${stage.id}/intro`);
    expect(canSkipIntro(s, stage, talkContextOf(reg, s))).toBe(false);
  });

  it('既読で加入済みなら飛ばせる。未読なら飛ばせない', () => {
    const read = markTalkRead(newSave(reg), `${stage.id}/intro`);
    expect(canSkipIntro({ ...read, members: ['ally05'] }, stage, talkContextOf(reg, { ...read, members: ['ally05'] }))).toBe(true);
    expect(canSkipIntro({ ...newSave(reg), members: ['ally05'] }, stage, talkContextOf(reg, { ...newSave(reg), members: ['ally05'] }))).toBe(false);
  });

  it('加入の会話が無いステージは既読だけで飛ばせる', () => {
    const s = markTalkRead(newSave(reg), `${base.id}/intro`);
    expect(canSkipIntro(s, { ...base, joins: [] }, talkContextOf(reg, s))).toBe(true);
  });
});

describe('applyStageClear: 一番速いクリアの記録', () => {
  const reg = testRegistry();
  const clear = (bestTimes: Record<string, number>, time: number) =>
    applyStageClear(reg, { ...newSave(reg), bestTimes }, 'stage1', battleWith({ time }));

  it('初めてのクリアは記録更新で、best が今回の秒', () => {
    const r = clear({}, 75.3);
    expect(r.clear).toMatchObject({ seconds: 75.3, best: 75.3, prevBest: null, isRecord: true });
    expect(r.save.bestTimes.stage1).toBe(75.3);
  });
  it('前より速ければ書き換えて記録更新', () => {
    const r = clear({ stage1: 80 }, 70);
    expect(r.clear).toMatchObject({ seconds: 70, best: 70, prevBest: 80, isRecord: true });
    expect(r.save.bestTimes.stage1).toBe(70);
  });
  it('前より遅ければ変えず、記録更新でない', () => {
    const r = clear({ stage1: 60 }, 70);
    expect(r.clear).toMatchObject({ seconds: 70, best: 60, prevBest: 60, isRecord: false });
    expect(r.save.bestTimes.stage1).toBe(60);
  });
  it('同じ秒は記録更新でない', () => {
    const r = clear({ stage1: 60 }, 60);
    expect(r.clear.isRecord).toBe(false);
    expect(r.save.bestTimes.stage1).toBe(60);
  });
  it('ほかのステージの記録は変えない。元のセーブも書き換えない', () => {
    const base = { ...newSave(reg), bestTimes: { stage2: 33 } };
    const r = applyStageClear(reg, base, 'stage1', battleWith({ time: 50 }));
    expect(r.save.bestTimes).toEqual({ stage2: 33, stage1: 50 });
    expect(base.bestTimes).toEqual({ stage2: 33 });
  });
});

describe('applyStageClear: xpRate', () => {
  it('xpRate 0.5 の仲間のクリアボーナスは floor(clearXp × 0.5)。経験値は整数', () => {
    const base = testRegistry();
    const units = new Map(base.units);
    units.set('roran', { ...base.units.get('roran')!, xpRate: 0.5 });
    const reg: Registry = { ...base, units, growth: { ...base.growth, clearXp: 7 } };
    const state = freshBattle(reg);
    const r = applyStageClear(reg, newSave(reg), state.stage.id, state);
    expect(r.save.units.roran).toEqual(applyXp({ level: 1, xp: 0 }, 3, reg.growth));
    expect(Number.isInteger(r.save.units.roran!.xp)).toBe(true);
    // xpRate を書かない仲間は clearXp そのまま
    expect(r.save.units.gau).toEqual(applyXp({ level: 1, xp: 0 }, 7, reg.growth));
  });
});

describe('ステージ 10 をクリア済みのセーブ', () => {
  it('真相を見ていれば、ステージ 11 が開いている', () => {
    const reg = testRegistry();
    const cleared = Array.from({ length: 10 }, (_, i) => `stage${i + 1}`);
    expect(reg.stages[10]?.id).toBe('stage11');
    expect(isStageUnlocked(reg, { ...newSave(reg), clearedStageIds: cleared, truthSeen: true }, 10)).toBe(true);
  });
});

describe('アイテムと真相', () => {
  const reg = testRegistry();
  const index11 = reg.stages.findIndex((s) => s.id === 'stage11');
  const clear = (stageId: string, over: Partial<SaveData>) =>
    applyStageClear(reg, { ...newSave(reg), ...over }, stageId, battleWith()).save;

  it('10 をクリアしても、真相を見るまで 11 は開かない', () => {
    const save = { ...newSave(reg), clearedStageIds: ['stage10'] };
    expect(isStageUnlocked(reg, save, index11)).toBe(false);
    expect(isStageUnlocked(reg, { ...save, truthSeen: true }, index11)).toBe(true);
  });
  it('10 のクリアで truthSeen が立つのは 3 つそろっているときだけ', () => {
    expect(clear('stage10', { items: ['pendant', 'book'] }).truthSeen).toBe(false);
    expect(clear('stage10', { items: ['pendant', 'book', 'flag'] }).truthSeen).toBe(true);
    expect(clear('stage9', { items: ['pendant', 'book', 'flag'] }).truthSeen).toBe(false);
  });
  it('進み具合', () => {
    const s = newSave(reg);
    expect(storyPhase(s)).toBe('start');
    expect(storyPhase({ ...s, clearedStageIds: ['stage10'] })).toBe('falseEnd');
    expect(storyPhase({ ...s, clearedStageIds: ['stage10'], truthSeen: true })).toBe('truth');
    expect(storyPhase({ ...s, clearedStageIds: ['stage10', 'stage20'], truthSeen: true })).toBe('end');
  });
});

describe('ステージ選択に出す数', () => {
  it('真相を見るまで 10 個、見た後は 20 個', () => {
    const reg = testRegistry();
    const save = { ...newSave(reg), clearedStageIds: ['stage10'] };
    expect(visibleStageCount(reg, save)).toBe(10);
    expect(visibleStageCount(reg, { ...save, truthSeen: true })).toBe(20);
  });
});

describe('拾ったアイテム', () => {
  const reg = testRegistry();
  const found = (...items: string[]): BattleState => ({ ...battleWith(), itemsFound: items }) as unknown as BattleState;

  it('勝つと、決まった順でセーブに入り、重複しない', () => {
    const save = { ...newSave(reg), items: ['flag' as const] };
    expect(applyStageClear(reg, save, 'stage4', found('pendant')).save.items).toEqual(['pendant', 'flag']);
    expect(applyStageClear(reg, save, 'stage8', found('flag')).save.items).toEqual(['flag']);
  });

  it('10 の真相は、始まる前の所持で決まる', () => {
    const save = { ...newSave(reg), items: ['pendant' as const, 'book' as const] };
    expect(applyStageClear(reg, save, 'stage10', found('flag')).save.truthSeen).toBe(false);
  });
});

describe('だいじなものの枠を出すか', () => {
  const save = newSave(testRegistry());
  const garum = ['pendant', 'book', 'flag'] as const;

  it('枠は、真相の前は 3 つ、後は 6 つ', () => {
    expect(keyItems({ ...save, clearedStageIds: ['stage10'] })).toEqual(garum);
    expect(keyItems({ ...save, truthSeen: true })).toEqual([...garum, 'water', 'bell', 'stone']);
  });

  it('押すと話が読める枠', () => {
    const truth = { ...save, truthSeen: true, items: [...garum, 'bell' as const] };
    expect(hintedItems(save)).toEqual([]);
    expect(hintedItems({ ...save, clearedStageIds: ['stage10'], items: ['book'] })).toEqual(['pendant', 'flag']);
    expect(hintedItems({ ...save, clearedStageIds: ['stage10'], items: [...garum] })).toEqual(garum);
    // ザルバに会う（20 の開始の会話を読む）までは出さない
    expect(hintedItems(truth)).toEqual([]);
    expect(hintedItems({ ...truth, readTalks: ['stage20/intro:1,2'] })).toEqual(['water', 'stone']);
    expect(hintedItems({ ...truth, readTalks: ['stage2/intro'] })).toEqual([]);
  });

  it('最初の 1 つを取るか、10 をクリアしたら出す', () => {
    expect(showsKeyItems(save)).toBe(false);
    expect(showsKeyItems({ ...save, items: ['book'] })).toBe(true);
    expect(showsKeyItems({ ...save, clearedStageIds: ['stage10'] })).toBe(true);
    expect(showsKeyItems({ ...save, clearedStageIds: ['stage9'] })).toBe(false);
  });
});

describe('村をたずねる', () => {
  const reg = testRegistry();
  const stage = (id: string) => reg.stages.find((s) => s.id === id)!;

  it('たずねられるのは、クリア済みで村のあるステージだけ', () => {
    const save = { ...newSave(reg), clearedStageIds: ['stage1', 'stage10'] };
    expect(canVisit(save, stage('stage1'))).toBe(true);
    expect(canVisit(save, stage('stage3'))).toBe(false);
    expect(canVisit(save, stage('stage10'))).toBe(false); // 村が無い
  });

  it('たずねるのはロラン。ガルムが仲間なら、まずガルムの話を 1 度読み、その後はロラン', () => {
    const s = stage('stage17');
    let save: SaveData = { ...newSave(reg), clearedStageIds: ['stage17'], truthSeen: true };
    expect(visitCaller(reg, save, s, 'v1')).toBe('roran');
    save = { ...save, members: ['ally17'] };
    expect(visitCaller(reg, save, s, 'v1')).toBe('ally17');
    save = markTalkRead(save, visitKey(s, 'v1', 'ally17', talkContextOf(reg, save)));
    expect([visitCaller(reg, save, s, 'v1'), visitUnread(reg, save, s, 'v1')]).toEqual(['roran', true]);
    save = markTalkRead(save, visitKey(s, 'v1', 'roran', talkContextOf(reg, save)));
    expect([visitCaller(reg, save, s, 'v1'), visitUnread(reg, save, s, 'v1')]).toEqual(['roran', false]);
  });

  it('11 以降の村は、20 をクリアすると、どこも新しい話がある', () => {
    const cleared = reg.stages.map((s) => s.id).filter((id) => id !== 'stage20');
    // 11 の村は、試作で決めた会話のまま
    for (const s of reg.stages.filter((x) => Number(x.id.slice(5)) > 11)) for (const v of s.villages) {
      let save: SaveData = { ...newSave(reg), clearedStageIds: cleared, truthSeen: true, members: ['ally17'] };
      for (const who of ['ally17', 'roran']) save = markTalkRead(save, visitKey(s, v.id, who, talkContextOf(reg, save)));
      expect(visitUnread(reg, save, s, v.id), `${s.id} ${v.id}`).toBe(false);
      expect(visitUnread(reg, { ...save, clearedStageIds: [...cleared, 'stage20'] }, s, v.id), `${s.id} ${v.id}`).toBe(true);
    }
  });

  it('20 に勝ったら、アイテムは 6 つともそろった扱い（読み込み直したときと同じ）', () => {
    const save: SaveData = { ...newSave(reg), truthSeen: true, items: ['pendant', 'book', 'flag', 'water'] };
    const battle = createBattleState(reg, stage('stage20'), save, 1);
    expect(applyStageClear(reg, save, 'stage20', battle).save.items).toHaveLength(6);
  });

  it('一度読めば未読でなくなり、ガルムが加わると新しい会話でまた未読になる', () => {
    const s = stage('stage1');
    let save: SaveData = { ...newSave(reg), clearedStageIds: ['stage1'], truthSeen: true };
    expect(visitUnread(reg, save, s, 'v1')).toBe(true);
    save = markTalkRead(save, visitKey(s, 'v1', 'gau', talkContextOf(reg, save)));
    expect(visitUnread(reg, save, s, 'v1')).toBe(false);
    save = { ...save, members: ['ally17'] };
    expect(visitUnread(reg, save, s, 'v1')).toBe(true);
    save = markTalkRead(save, visitKey(s, 'v1', 'ally17', talkContextOf(reg, save)));
    expect(visitUnread(reg, save, s, 'v1')).toBe(false);
  });

  it('話すことが無ければ、未読にしない', () => {
    const s = { ...stage('stage1'), villages: [{ ...stage('stage1').villages[0]!, talk: [] }] };
    expect(visitUnread(reg, newSave(reg), s, 'v1')).toBe(false);
  });
});
