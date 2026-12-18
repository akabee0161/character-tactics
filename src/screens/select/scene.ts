import { partyIds } from '../../core/party';
import { hitRect } from '../../ui/hit';
import { STAGE_LIST_VIEW, rosterSlot, stageListContentH } from '../../ui/layout';
import { clampScroll, isTap, maxScroll } from '../../ui/scroll';
import { stageTapTarget } from '../../ui/select-tap';
import { allyCardFromSave, enemyCard, stageEnemies } from '../../ui/stat-card';
import type { App } from '../shared/app';
import { goTo } from '../shared/app';
import { drawOverlay, openOverlay, tapOverlay } from '../shared/overlay-layer';
import type { Scene } from '../shared/scene';
import { beginStage } from '../shared/session';
import { drawStageSelect } from './view';

/** ステージ選択に入る。入るたびに一覧を一番上へ戻し、重ねた物と縦送りを捨てる */
export function enterSelect(app: App): void {
  app.select.scrollY = 0;
  app.select.drag = null;
  app.overlay = null;
  goTo(app, 'select');
}

function scrollMax(app: App): number {
  return maxScroll(stageListContentH(app.reg.stages.length), STAGE_LIST_VIEW.h);
}

/**
 * ステージ選択。上はステージの一覧（縦に送れる）、下は仲間の一覧。
 * 一覧の上で押して、ほとんど動かさずに離したらステージを選ぶ。動かしたら送るだけ
 */
export const selectScene: Scene = {
  draw(app, ctx, images) {
    drawStageSelect(ctx, app.reg, app.save, images, app.select.scrollY);
    drawOverlay(app, ctx, images);
  },

  pointerDown(app, { p, pointerId }) {
    if (app.overlay) {
      tapOverlay(app, p);
      return;
    }
    // 1 本目の指で一覧を送っている間は、2 本目の指で新しい操作を始めない（マップの操作と同じ）
    if (app.select.drag !== null) return;
    const ids = partyIds(app.reg, app.save.members);
    for (let i = 0; i < ids.length; i++) {
      if (hitRect(rosterSlot(i), p)) {
        openOverlay(app, { kind: 'card', card: allyCardFromSave(app.reg, app.save, ids[i]!), back: null });
        return;
      }
    }
    if (hitRect(STAGE_LIST_VIEW, p)) {
      app.select.drag = { pointerId, startY: p.y, startScrollY: app.select.scrollY };
      app.services.capture(pointerId);
    }
  },

  pointerMove(app, { p, pointerId }) {
    const drag = app.select.drag;
    if (!drag || pointerId !== drag.pointerId) return;
    app.select.scrollY = clampScroll(drag.startScrollY - (p.y - drag.startY), scrollMax(app));
  },

  pointerUp(app, { p, pointerId }) {
    const drag = app.select.drag;
    if (!drag || pointerId !== drag.pointerId) return;
    app.select.drag = null;
    // 指がほとんど動いていなければ選んだとみなす。動いていればスクロールだった
    if (app.overlay || !isTap(p.y - drag.startY)) return;
    const target = stageTapTarget(app.reg, app.save, { x: p.x, y: p.y + app.select.scrollY });
    if (target.type === 'stage') {
      beginStage(app, target.index, false);
    } else if (target.type === 'enemies') {
      const stage = app.reg.stages[target.index]!;
      const enemies = stageEnemies(app.reg, stage);
      openOverlay(app, {
        kind: 'enemies', title: stage.name, enemies,
        cards: enemies.map((e) => enemyCard(app.reg, e.defId, e.count, stage.enemyLevel)),
      });
    }
  },

  pointerCancel(app, { pointerId }) {
    if (app.select.drag?.pointerId === pointerId) app.select.drag = null;
  },
};
