import { partyIds } from '../../core/party';
import { pickFalseEndTalk, pickMistHints } from '../../core/dialogue';
import { hintedItems, keyItems, showsKeyItems, talkContextOf, visibleStageCount } from '../../save/progression';
import { hitRect } from '../shared/hit';
import { startStoryTalk } from '../story-talk/scene';
import { ROSTER_VIEW, SOUND_BTN, STAGE_LIST_VIEW, itemSlot, rosterScrollMax, rosterSlot, stageListContentH } from './layout';
import { clampScroll, isTap, maxScroll } from '../shared/scroll';
import { stageTapTarget } from './select-tap';
import { allyCardFromSave, enemyCard, stageEnemies } from '../shared/stat-card';
import type { App } from '../shared/app';
import { goTo, toggleSound } from '../shared/app';
import { drawOverlay, openOverlay, openVisit, tapOverlay } from '../shared/overlay-layer';
import type { Scene } from '../shared/scene';
import { beginStage } from '../shared/session';
import { drawStageSelect } from './view';

/** ステージ選択に入る。入るたびに 2 つの一覧を一番上へ戻し、重ねた物と縦送りを捨てる */
export function enterSelect(app: App): void {
  app.select.scrollY = 0;
  app.select.rosterScroll = 0;
  app.select.drag = null;
  app.overlay = null;
  goTo(app, 'select');
}

function stageScrollMax(app: App): number {
  return maxScroll(stageListContentH(visibleStageCount(app.reg, app.save)), STAGE_LIST_VIEW.h);
}

/**
 * ステージ選択。上はステージの一覧、下は仲間の一覧。どちらも縦に送れる（仲間は 16 人目から）。
 * 一覧の上で押して、ほとんど動かさずに離したらステージ（仲間は強さの札）を選ぶ。動かしたら送るだけ
 */
export const selectScene: Scene = {
  draw(app, ctx, images) {
    drawStageSelect(ctx, app.reg, app.save, images, app.select.scrollY, app.select.rosterScroll, app.soundOn);
    drawOverlay(app, ctx, images);
  },

  pointerDown(app, { p, pointerId }) {
    if (app.overlay) {
      tapOverlay(app, p);
      return;
    }
    // 1 本目の指で一覧を送っている間は、2 本目の指で新しい操作を始めない（マップの操作と同じ）
    if (app.select.drag !== null) return;
    if (hitRect(SOUND_BTN, p)) {
      toggleSound(app);
      return;
    }
    const items = showsKeyItems(app.save) ? keyItems(app.save) : [];
    const item = items.find((_, i) => hitRect(itemSlot(i, items.length), p));
    if (item !== undefined) {
      if (!hintedItems(app.save).includes(item)) return;
      const lines = (app.save.truthSeen ? pickMistHints : pickFalseEndTalk)(app.reg, talkContextOf(app.reg, app.save), item);
      if (lines.length > 0) startStoryTalk(app, lines, null);
      return;
    }
    if (hitRect(ROSTER_VIEW, p)) {
      app.select.drag = { target: 'roster', pointerId, startX: p.x, startY: p.y, startScrollY: app.select.rosterScroll, moved: false };
      app.services.capture(pointerId);
    } else if (hitRect(STAGE_LIST_VIEW, p)) {
      app.select.drag = { target: 'stages', pointerId, startX: p.x, startY: p.y, startScrollY: app.select.scrollY, moved: false };
      app.services.capture(pointerId);
    }
  },

  pointerMove(app, { p, pointerId }) {
    const drag = app.select.drag;
    if (!drag || pointerId !== drag.pointerId) return;
    if (!isTap(p.y - drag.startY, p.x - drag.startX)) drag.moved = true;
    const next = drag.startScrollY - (p.y - drag.startY);
    if (drag.target === 'roster') app.select.rosterScroll = clampScroll(next, rosterScrollMax(partyIds(app.reg, app.save.members).length));
    else app.select.scrollY = clampScroll(next, stageScrollMax(app));
  },

  pointerUp(app, { p, pointerId }) {
    const drag = app.select.drag;
    if (!drag || pointerId !== drag.pointerId) return;
    app.select.drag = null;
    // 指がほとんど動いていなければ選んだとみなす。動いていればスクロールだった
    if (app.overlay || drag.moved || !isTap(p.y - drag.startY, p.x - drag.startX)) return;
    // 離した位置が見える範囲の外なら押したことにしない（範囲の外に切られた枠に当たらない）
    if (!hitRect(drag.target === 'roster' ? ROSTER_VIEW : STAGE_LIST_VIEW, p)) return;
    if (drag.target === 'roster') {
      const ids = partyIds(app.reg, app.save.members);
      const i = ids.findIndex((_, n) => hitRect(rosterSlot(n, app.select.rosterScroll), p));
      if (i >= 0) openOverlay(app, { kind: 'card', card: allyCardFromSave(app.reg, app.save, ids[i]!), back: null });
      return;
    }
    const target = stageTapTarget(app.reg, app.save, { x: p.x, y: p.y + app.select.scrollY });
    if (target.type === 'stage') {
      beginStage(app, target.index, false);
    } else if (target.type === 'visit') {
      openVisit(app, app.reg.stages[target.index]!);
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
