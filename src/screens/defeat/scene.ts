import { hitRect } from '../../ui/hit';
import { BTN } from '../../ui/layout';
import type { Scene } from '../shared/scene';
import { beginStage } from '../shared/session';
import { enterSelect } from '../select/scene';
import { drawDefeat } from './view';

/** 負け。「もう一度」は前に「始める」を押したときの出撃と置き場所で始め直す */
export const defeatScene: Scene = {
  draw(_app, ctx) {
    drawDefeat(ctx);
  },
  pointerDown(app, { p }) {
    const s = app.session;
    if (!s) return;
    if (hitRect(BTN.retry, p)) beginStage(app, s.stageIndex, true);
    else if (hitRect(BTN.toSelect, p)) enterSelect(app);
  },
};
