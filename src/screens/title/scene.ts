import { newSave } from '../../save/save';
import { hitRect } from '../shared/hit';
import { CONFIRM_BACK_BTN, CONFIRM_BOX, CONFIRM_ERASE_BTN, MAIN_BTN, NEW_BTN, SOUND_BTN } from './layout';
import { persist, toggleSound } from '../shared/app';
import type { App } from '../shared/app';
import type { Scene } from '../shared/scene';
import { enterSelect } from '../select/scene';
import { drawTitle } from './view';

/** セーブを作り直して、ステージ選択へ */
function startNew(app: App): void {
  app.confirmNew = false;
  app.save = newSave(app.reg);
  persist(app);
  enterSelect(app);
}

/**
 * タイトル。大きいボタンは、セーブがあれば「続きから」、無ければ「最初から」。
 * セーブがあるときの「最初から」は、消す前に 1 度確かめる
 */
export const titleScene: Scene = {
  draw(app, ctx, images) {
    drawTitle(ctx, app.reg, images, app.hasSave, app.soundOn, app.confirmNew);
  },
  pointerDown(app, { p }) {
    if (app.confirmNew) {
      if (hitRect(CONFIRM_ERASE_BTN, p)) startNew(app);
      else if (hitRect(CONFIRM_BACK_BTN, p) || !hitRect(CONFIRM_BOX, p)) app.confirmNew = false;
    } else if (hitRect(SOUND_BTN, p)) {
      toggleSound(app);
    } else if (hitRect(MAIN_BTN, p)) {
      if (app.hasSave) enterSelect(app);
      else startNew(app);
    } else if (app.hasSave && hitRect(NEW_BTN, p)) {
      app.confirmNew = true;
    }
  },
};
