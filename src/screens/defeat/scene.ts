import { hitRect } from '../shared/hit';
import { RETRY_BTN, TO_SELECT_BTN } from './layout';
import type { Scene } from '../shared/scene';
import { beginStage } from '../shared/session';
import { enterSelect } from '../select/scene';
import { drawDefeat } from './view';

/** 負け。回る矢印（もう一度）は前に「始める」を押したときの出撃と置き場所で始め直す */
export const defeatScene: Scene = {
  draw(app, ctx, images) {
    drawDefeat(ctx, app.reg, images);
  },
  pointerDown(app, { p }) {
    const s = app.session;
    if (!s) return;
    if (hitRect(RETRY_BTN, p)) beginStage(app, s.stageIndex, true);
    else if (hitRect(TO_SELECT_BTN, p)) enterSelect(app);
  },
};
