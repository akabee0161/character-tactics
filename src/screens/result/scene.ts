import { MAX_PARTY } from '../../core/constants';
import { hitRect } from '../shared/hit';
import { resultSlot, NEXT_BTN } from './layout';
import { cardFromGain } from '../shared/stat-card';
import { drawOverlay, openOverlay, tapOverlay } from '../shared/overlay-layer';
import type { App } from '../shared/app';
import type { Scene } from '../shared/scene';
import { pickItemHints } from '../../core/dialogue';
import { TRUTH_STAGE } from '../../core/story';
import { storyPhase, talkContextOf } from '../../save/progression';
import { startStoryTalk } from '../story-talk/scene';
import { enterSelect } from '../select/scene';
import { drawResult } from './view';

/** ステージ選択へ戻る。アイテムが足りずに 10 に勝った後は、足りない物のある場所を仲間が話してから */
function leaveResult(app: App): void {
  const stageId = app.session?.stageId;
  enterSelect(app);
  if (stageId === TRUTH_STAGE && storyPhase(app.save) === 'falseEnd') {
    startStoryTalk(app, pickItemHints(app.reg, talkContextOf(app.reg, app.save)), null);
  }
}

/** 勝った後の結果。レベルが上がった行を押すと、上がった能力のカードが開く */
export const resultScene: Scene = {
  draw(app, ctx, images) {
    const s = app.session;
    if (app.result && s) {
      const stage = app.reg.stages.find((st) => st.id === s.stageId)!;
      drawResult(ctx, app.reg, app.result.gains, app.result.clear, stage, images);
    }
    drawOverlay(app, ctx, images);
  },

  pointerDown(app, { p }) {
    if (app.overlay) {
      tapOverlay(app, p);
      return;
    }
    if (hitRect(NEXT_BTN, p)) {
      leaveResult(app);
      return;
    }
    const gains = app.result?.gains.slice(0, MAX_PARTY) ?? [];
    for (let i = 0; i < gains.length; i++) {
      const g = gains[i]!;
      if (g.leveledUp && !g.joined && hitRect(resultSlot(i), p)) {
        openOverlay(app, { kind: 'card', card: cardFromGain(app.reg, g), back: null });
        return;
      }
    }
  },
};
