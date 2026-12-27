import { pickStageOutro, talkKey } from '../../core/dialogue';
import type { TalkLine } from '../../core/dialogue';
import { completeRecruit } from '../../core/events';
import { drawBattle } from '../../render/battle/draw-battle';
import { resetAnim } from '../../render/anim';
import { tickEffects } from '../../render/effects';
import { applyStageClear, markTalkRead, talkContextOf } from '../../save/progression';
import { hitRect } from '../shared/hit';
import { TALK_MAX_LINES } from '../shared/layout';
import { SKIP_BTN } from './layout';
import { clearSpeech } from '../shared/speech';
import type { App } from '../shared/app';
import { goTo, persist, rememberTalk } from '../shared/app';
import type { Scene } from '../shared/scene';
import { TALK_MAX_WIDTH, startTalk } from '../shared/session';
import { advanceTalk, currentSpeaker, skipTalk, tickTalk } from '../shared/talk-state';
import type { TalkState } from '../shared/talk-state';
import { shouldBlip } from '../../audio/talk-blip';
import { lookupSpeaker } from '../../engine/registry';
import { drawTalk } from './view';

/** 文字送りを進め、新しい文字が出たら話し手の高さで鳴らす（1 回の更新で 1 回まで）。地の文と blip の無い話し手は鳴らさない */
export function tickWithSound(app: App, talk: TalkState, dt: number): void {
  const before = talk.shown;
  tickTalk(talk, dt);
  const speaker = currentSpeaker(talk);
  if (!app.soundOn || talk.done || speaker === null) return;
  const blip = lookupSpeaker(app.reg, speaker)?.blip;
  if (blip !== undefined && shouldBlip(talk.pages[talk.page] ?? [], before, talk.shown)) app.services.sound.blip(blip);
}

/**
 * 会話の画面。開始の会話（'talk'）・村/加入の会話（'event'）・終わりの会話（'outro'）は、
 * 「飛ばせるか」と「読み終えた後どこへ行くか」だけが違うので、1 つの作り方から作る。
 * 背景は止まった戦闘のマップ。会話は app.session.talk に入っている
 */
export function makeTalkScene(cfg: { canSkip(app: App): boolean; onDone(app: App): void }): Scene {
  return {
    update(app, realDt) {
      const s = app.session;
      if (!s) return;
      tickEffects(s.effects, realDt);
      if (s.talk) tickWithSound(app, s.talk, realDt);
    },

    draw(app, ctx, images) {
      const s = app.session;
      if (!s?.talk) return;
      drawBattle(ctx, app.reg, s.battle, null, s.effects, s.escorts, images, s.anim);
      drawTalk(ctx, app.reg, s.talk, cfg.canSkip(app), images);
    },

    pointerDown(app, { p }) {
      const talk = app.session?.talk;
      if (!talk) return;
      if (cfg.canSkip(app) && hitRect(SKIP_BTN, p)) skipTalk(talk);
      else advanceTalk(talk, app.services.measure, TALK_MAX_WIDTH, TALK_MAX_LINES);
      if (talk.done) cfg.onDone(app);
    },
  };
}

/** 開始の会話。同じ中身が既読なら飛ばせる。読み切ったら既読を記録して配置へ */
export const talkScene = makeTalkScene({
  canSkip: (app) => app.session?.talkSkippable === true,
  onDone(app) {
    rememberTalk(app, app.session!.talkKey);
    goTo(app, 'placement');
  },
});

/** 村・アイテムの会話を終える。残っているレベルアップの札があれば先に出し、なければ戦闘へ戻る */
function endVillageTalk(app: App): void {
  const s = app.session!;
  s.talk = null;
  // 同じ tick に加入の予約があれば、札より先に加入の会話（次の update で nextInterrupt が拾う）
  goTo(app, s.levelUps.length > 0 && s.battle.pendingRecruit === null ? 'levelup' : 'battle');
}

/** 加入の会話を終える。仲間を足して戦闘へ戻る */
function endRecruitTalk(app: App): void {
  const s = app.session!;
  completeRecruit(s.battle);
  s.talk = null;
  // 同じ tick のレベルアップの札が残っていれば、戦闘が進む前に出す
  goTo(app, s.levelUps.length > 0 ? 'levelup' : 'battle');
}

function endEventTalk(app: App): void {
  rememberTalk(app, app.session!.talkKey);
  if (app.session!.eventTalkIsRecruit) endRecruitTalk(app);
  else endVillageTalk(app);
}

/** 村の会話・加入の会話。「飛ばす」は無く、タップは必ず 1 行進むだけ */
export const eventScene = makeTalkScene({ canSkip: () => false, onDone: endEventTalk });

/**
 * 戦闘の途中に村・アイテムの会話（recruit = false）か加入の会話（true）を始める。会話が空なら、すぐに読み終えた扱い。
 * readKey は読み終えたら覚える鍵（村の会話。戦いの途中で聞いた話を、たずねる画面で未読にしない）
 */
export function startEventTalk(app: App, lines: TalkLine[], recruit: boolean, readKey: string | null = null): void {
  const s = app.session!;
  s.talk = startTalk(app, lines);
  s.eventTalkIsRecruit = recruit;
  s.talkKey = readKey;
  if (s.talk.done) endEventTalk(app);
  else goTo(app, 'event');
}

/** 勝利の後始末。終わりの会話があってもなくても、必ずここを 1 度だけ通す */
function finishStage(app: App): void {
  const s = app.session!;
  const r = applyStageClear(app.reg, app.save, s.stageId, s.battle);
  app.save = markTalkRead(r.save, s.talkKey!);
  persist(app);
  app.result = { gains: r.gains, clear: r.clear };
  goTo(app, 'result');
}

/** 終わりの会話。同じ中身を読んだことがあれば「飛ばす」を出す。読み切ったら結果へ */
export const outroScene = makeTalkScene({
  canSkip: (app) => app.session?.talkSkippable === true,
  onDone: finishStage,
});

/** 勝ったときに呼ぶ。終わりの会話があれば会話へ、無ければすぐ結果へ */
export function startOutro(app: App): void {
  const s = app.session!;
  clearSpeech(s.speech); // 会話の邪魔になるので消す。時間は止まっている
  // クリアを記録する前のセーブで作る（真相の回の進み具合は、まだ前のまま）
  const ctx = talkContextOf(app.reg, app.save, s.battle.joined);
  s.talk = startTalk(app, pickStageOutro(app.reg, s.battle.stage, ctx));
  s.talkKey = talkKey(s.battle.stage, 'outro', ctx);
  s.talkSkippable = app.save.readTalks.includes(s.talkKey);
  if (s.talk.done) {
    finishStage(app);
    return;
  }
  // battle.time は勝利で止まる。anim を持ち越すと最後の攻撃者が
  // 攻撃コマのまま固まって見えるので、終わりの会話の始めに消す
  resetAnim(s.anim);
  goTo(app, 'outro');
}
