import { newSave } from '../../save/save';
import { hitRect } from '../../ui/hit';
import { BTN } from '../../ui/layout';
import { persist } from '../shared/app';
import type { Scene } from '../shared/scene';
import { enterSelect } from '../select/scene';
import { drawTitle } from './view';

/** タイトル。「最初から」はセーブを作り直す。「続きから」はセーブがあるときだけ押せる */
export const titleScene: Scene = {
  draw(app, ctx) {
    drawTitle(ctx, app.hasSave);
  },
  pointerDown(app, { p }) {
    if (hitRect(BTN.titleNew, p)) {
      app.save = newSave(app.reg);
      persist(app);
      enterSelect(app);
    } else if (app.hasSave && hitRect(BTN.titleContinue, p)) {
      enterSelect(app);
    }
  },
};
