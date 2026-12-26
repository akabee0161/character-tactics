import type { TalkLine } from '../../core/dialogue';
import { drawStageSelect } from '../select/view';
import { goTo, rememberTalk } from '../shared/app';
import type { App } from '../shared/app';
import { TALK_MAX_LINES } from '../shared/layout';
import type { Scene } from '../shared/scene';
import { TALK_MAX_WIDTH, beginStage, startTalk } from '../shared/session';
import { advanceTalk } from '../shared/talk-state';
import { tickWithSound } from '../talk/scene';
import { drawTalk } from '../talk/view';

function finish(app: App): void {
  const readKey = app.storyTalk?.readKey ?? null;
  const retry = app.storyTalk?.retry ?? null;
  app.storyTalk = null;
  rememberTalk(app, readKey);
  if (retry !== null) {
    beginStage(app, retry, true);
    return;
  }
  // enterSelect は送った位置を戻すので使わない
  goTo(app, 'select');
}

/**
 * 戦わない会話（足りないアイテムの手がかり・村をたずねる）を始める。背景はステージ選択。
 * 読み終えると readKey を既読にして、ステージ選択へ戻る（retry にステージの番号を渡すと、選択へ戻らずにそのステージへ挑み直す）。会話が空なら、すぐに読み終えた扱い
 */
export function startStoryTalk(app: App, lines: TalkLine[], readKey: string | null, retry: number | null = null): void {
  const talk = startTalk(app, lines);
  app.overlay = null;
  app.select.drag = null;
  app.storyTalk = { talk, readKey, retry };
  if (talk.done) finish(app);
  else goTo(app, 'storyTalk');
}

export const storyTalkScene: Scene = {
  update(app, realDt) {
    if (app.storyTalk) tickWithSound(app, app.storyTalk.talk, realDt);
  },

  draw(app, ctx, images) {
    if (!app.storyTalk) return;
    drawStageSelect(ctx, app.reg, app.save, images, app.select.scrollY, app.select.rosterScroll, app.soundOn);
    drawTalk(ctx, app.reg, app.storyTalk.talk, false, images);
  },

  pointerDown(app) {
    if (!app.storyTalk) return;
    advanceTalk(app.storyTalk.talk, app.services.measure, TALK_MAX_WIDTH, TALK_MAX_LINES);
    if (app.storyTalk.talk.done) finish(app);
  },
};
