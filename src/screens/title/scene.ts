import { newSave } from '../../save/save';
import { hitRect } from '../shared/hit';
import { NEW_BTN, CONTINUE_BTN, SOUND_BTN } from './layout';
import { persist, toggleSound } from '../shared/app';
import type { Scene } from '../shared/scene';
import { enterSelect } from '../select/scene';
import { drawTitle } from './view';

/** タイトル。「最初から」はセーブを作り直す。「続きから」はセーブがあるときだけ押せる */
export const titleScene: Scene = {
  draw(app, ctx) {
    drawTitle(ctx, app.hasSave, app.soundOn);
  },
  pointerDown(app, { p }) {
    if (hitRect(SOUND_BTN, p)) {
      toggleSound(app);
    } else if (hitRect(NEW_BTN, p)) {
      app.save = newSave(app.reg);
      persist(app);
      enterSelect(app);
    } else if (app.hasSave && hitRect(CONTINUE_BTN, p)) {
      enterSelect(app);
    }
  },
};
