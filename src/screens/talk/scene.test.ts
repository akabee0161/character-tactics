import { describe, expect, it } from 'vitest';
import { pickStageIntro, pickStageOutro } from '../../core/dialogue';
import { newSave } from '../../save/save';
import { canSkipIntro, talkContextOf } from '../../save/progression';
import { GARUM_ITEMS } from '../../core/story';
import type { TalkWhen } from '../../engine/schema/stage-events';
import { SKIP_BTN } from './layout';
import type { App } from '../shared/app';
import { beginStage } from '../shared/session';
import { inside, makeTestApp, tap, testRegistry } from '../shared/test-app';
import { startEventTalk, startOutro } from './scene';
import { SCENES } from '../shared/scenes';

/** 会話の窓の中（「飛ばす」の外）を、画面が替わるまで押し続ける */
function readThrough(app: App): void {
  const scene = app.scene;
  for (let i = 0; i < 500 && app.scene === scene; i++) tap(app, { x: 100, y: 800 });
  expect(app.scene).not.toBe(scene);
}

const reg = testRegistry();
const introIndex = reg.stages.findIndex((st) => pickStageIntro(reg, st, talkContextOf(reg, newSave(reg))).length > 0);
const outroIndex = reg.stages.findIndex((st) => pickStageOutro(reg, st, talkContextOf(reg, newSave(reg))).length > 0);

describe('開始の会話', () => {
  it('最後まで読むと既読を記録して配置へ', () => {
    const app = makeTestApp();
    beginStage(app, 0, false);
    expect(app.scene).toBe('talk');
    readThrough(app);
    expect(app.scene).toBe('placement');
    expect(app.save.readTalks).toContain('stage1/intro');
    expect(JSON.parse(app.services.storage.written()!).readTalks).toContain('stage1/intro');
  });

  it('未読では「飛ばす」の場所を押しても 1 歩進むだけ', () => {
    const app = makeTestApp();
    beginStage(app, introIndex, false);
    const before = { ...app.session!.talk! };
    tap(app, inside(SKIP_BTN));
    expect(app.scene).toBe('talk');
    expect(app.session!.talk!.done).toBe(false);
    expect(app.session!.talk!.shown).not.toBe(before.shown);
  });

  it('飛ばせるとき（既読で加入も済み）は「飛ばす」で配置へ', () => {
    const stage = reg.stages[introIndex]!;
    const save = {
      ...newSave(reg),
      readTalks: [`${stage.id}/intro`],
      members: stage.joins.map((j) => j.unitId),
    };
    expect(canSkipIntro(save, stage, talkContextOf(reg, save))).toBe(true);
    const app = makeTestApp({ save });
    beginStage(app, introIndex, false);
    tap(app, inside(SKIP_BTN));
    expect(app.scene).toBe('placement');
  });

  it('開始の会話が空のステージは、始めてすぐ配置', () => {
    // 今のステージはどれも開始の会話を持つので、ステージ 1 の会話と加入を空にした写しで確かめる
    const app = makeTestApp();
    const [first, ...rest] = reg.stages;
    app.reg = { ...reg, stages: [{ ...first!, intro: [], joins: [] }, ...rest] };
    beginStage(app, 0, false);
    expect(app.scene).toBe('placement');
  });
});

describe('終わりの会話', () => {
  it('最後まで読むと、クリアを記録して結果へ', () => {
    const app = makeTestApp();
    beginStage(app, outroIndex, false);
    startOutro(app);
    expect(app.scene).toBe('outro');
    readThrough(app);
    expect(app.scene).toBe('result');
    expect(app.result).not.toBeNull();
    expect(app.save.clearedStageIds).toContain(reg.stages[outroIndex]!.id);
  });

  it('初めてのクリアでは「飛ばす」が出ない（押しても 1 歩進むだけ）', () => {
    const app = makeTestApp();
    beginStage(app, outroIndex, false);
    startOutro(app);
    tap(app, inside(SKIP_BTN));
    expect(app.scene).toBe('outro');
  });
});

describe('村・加入の会話', () => {
  const LINES = [{ speaker: null, text: 'あ' }];

  it('村の会話を読み終えると、レベルアップの札が待っていれば札へ、なければ戦闘へ', () => {
    const app = makeTestApp();
    beginStage(app, 0, false);
    startEventTalk(app, LINES, false);
    expect(app.scene).toBe('event');
    readThrough(app);
    expect(app.scene).toBe('battle');

    const app2 = makeTestApp();
    beginStage(app2, 0, false);
    app2.session!.levelUps = [{ type: 'levelUp' } as never];
    startEventTalk(app2, LINES, false);
    readThrough(app2);
    expect(app2.scene).toBe('levelup');
  });

  it('会話が空なら、すぐ読み終えた扱いで戦闘へ', () => {
    const app = makeTestApp();
    beginStage(app, 0, false);
    startEventTalk(app, [], false);
    expect(app.scene).toBe('battle');
    expect(app.session!.talk).toBeNull();
  });
});

describe('条件で変わる終わりの会話', () => {
  const line = (text: string, when?: TalkWhen) => ({ speaker: null, text, lineId: null, ...(when ? { when } : {}) });
  /** ステージ 1 の終わりの会話を差し替えた App */
  const appWith = (outro: ReturnType<typeof line>[]) => {
    const app = makeTestApp();
    const [first, ...rest] = reg.stages;
    app.reg = { ...reg, stages: [{ ...first!, outro }, ...rest] };
    return app;
  };
  const finish = (app: App): void => {
    beginStage(app, 0, false);
    startOutro(app);
  };

  it('アイテム不足の結末を読んだ後でも、別の結末は飛ばせない。2 回目は飛ばせる', () => {
    const app = appWith([line('不足', { garumItems: 'short' }), line('そろった', { garumItems: 'all' })]);
    finish(app);
    readThrough(app);
    expect(app.scene).toBe('result');

    app.save = { ...app.save, items: [...GARUM_ITEMS] };
    finish(app);
    tap(app, inside(SKIP_BTN));
    expect(app.scene).toBe('outro');
    readThrough(app);

    finish(app);
    tap(app, inside(SKIP_BTN));
    expect(app.scene).toBe('result');
  });

  it('この戦闘で加わった仲間は、終わりの会話で話せる', () => {
    const app = appWith([line('共通'), line('仲間の行', { member: ['ally06'] })]);
    beginStage(app, 0, false);
    app.session!.battle.joined.push('ally06');
    startOutro(app);
    expect(app.session!.talk!.lines.map((l) => l.text)).toEqual(['共通', '仲間の行']);
  });
});

describe('会話の音', () => {
  /** 鳴らした高さを覚える App。ステージ 1 の開始の会話を lines に差し替える */
  const appWith = (speaker: string | null, soundOn = true) => {
    const app = makeTestApp();
    const [first, ...rest] = reg.stages;
    app.reg = { ...reg, stages: [{ ...first!, intro: [{ speaker, text: 'あいうえおかきくけこ', lineId: null }] }, ...rest] };
    const played: string[] = [];
    app.services.sound = { blip: (kind) => { played.push(kind); }, unlock: () => {} };
    app.soundOn = soundOn;
    beginStage(app, 0, false);
    return { app, played };
  };
  const run = (app: App, frames: number): void => {
    for (let i = 0; i < frames; i++) SCENES[app.scene]!.update?.(app, 1 / 30);
  };

  it('文字送りに合わせて、話し手の高さで 2 文字に 1 回鳴る', () => {
    const { app, played } = appWith('roran');
    run(app, 30);
    expect(played).toEqual(['man', 'man', 'man', 'man', 'man']);
  });

  it('地の文と、音を消したときは鳴らさず、会話は進む', () => {
    for (const { app, played } of [appWith(null), appWith('roran', false)]) {
      run(app, 30);
      expect(played).toEqual([]);
      readThrough(app);
      expect(app.scene).toBe('placement');
    }
  });

  it('押して全文を出したときは、まとめて鳴らない', () => {
    const { app, played } = appWith('roran');
    tap(app, { x: 100, y: 800 });
    run(app, 30);
    expect(played).toEqual([]);
  });
});
