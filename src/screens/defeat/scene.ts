import { pickMistHints } from '../../core/dialogue';
import { LAST_STAGE, ZARUBA_ITEMS } from '../../core/story';
import { talkContextOf } from '../../save/progression';
import { hitRect } from '../shared/hit';
import { RETRY_BTN, TO_SELECT_BTN } from './layout';
import type { App } from '../shared/app';
import type { TalkLine } from '../../core/dialogue';
import type { Scene } from '../shared/scene';
import { beginStage } from '../shared/session';
import { enterSelect } from '../select/scene';
import { startStoryTalk } from '../story-talk/scene';
import { drawDefeat } from './view';

/**
 * 20 でザルバ用のアイテムが足りずに負けたときの、霧を晴らす物の話。足りない物が変わると別の話になるよう、鍵に入れる。
 * ほかのステージ・そろっているときは null
 */
function mistTalk(app: App, stageId: string): { lines: TalkLine[]; key: string } | null {
  if (stageId !== LAST_STAGE) return null;
  const lines = pickMistHints(app.reg, talkContextOf(app.reg, app.save));
  const missing = ZARUBA_ITEMS.filter((id) => !app.save.items.includes(id));
  return lines.length === 0 ? null : { lines, key: `${LAST_STAGE}/mist:${missing.join(',')}` };
}

/** 負け。回る矢印（もう一度）は前に「始める」を押したときの出撃と置き場所で始め直す */
export const defeatScene: Scene = {
  draw(app, ctx, images) {
    drawDefeat(ctx, app.reg, images);
  },
  pointerDown(app, { p }) {
    const s = app.session;
    if (!s) return;
    const mist = mistTalk(app, s.stageId);
    if (hitRect(RETRY_BTN, p)) {
      // 押し続ける人にも勝てない理由が届くよう、まだ読んでいなければ先に話す
      if (mist !== null && !app.save.readTalks.includes(mist.key)) startStoryTalk(app, mist.lines, mist.key, s.stageIndex);
      else beginStage(app, s.stageIndex, true);
    } else if (hitRect(TO_SELECT_BTN, p)) {
      enterSelect(app);
      if (mist !== null) startStoryTalk(app, mist.lines, mist.key);
    }
  },
};
