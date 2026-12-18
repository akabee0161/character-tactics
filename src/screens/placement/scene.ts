import { canChooseSortie, sortieCandidates } from '../../core/sortie';
import { beginBattle, placeUnit } from '../../core/state';
import { lookupDef } from '../../engine/registry';
import { tickEffects } from '../../render/effects';
import { logicalToMap } from '../../render/viewport';
import { hitRect, pickUnit } from '../shared/hit';
import { BOTTOM_PANEL_Y, MESSAGE_BAR } from '../shared/layout';
import { SORTIE_BTN, START_BTN } from './layout';
import { cardFromUnit, stageEnemies } from '../shared/stat-card';
import type { App } from '../shared/app';
import { goTo, persist } from '../shared/app';
import {
  allyAt, beginMapGesture, cancelMapPointer, endMapPointer, moveMapPointer, portraitAt, unitBody,
} from '../shared/map-pointer';
import { openOverlay, overlayPointerCancel, overlayPointerDown, overlayPointerMove, overlayPointerUp } from '../shared/overlay-layer';
import { newSortieOverlay } from '../shared/overlay';
import type { Scene } from '../shared/scene';
import { drawPlacementScreen } from './view';

/** 「始める」。今の出撃を前回の出撃としてセーブに残し、挑み直しのために出撃と置き場所も覚えてから戦闘へ */
function startBattle(app: App): void {
  const s = app.session!;
  s.pointerStart = null;
  const players = s.battle.units.filter((u) => u.side === 'player');
  const sortie = players.map((u) => u.defId);
  app.save = { ...app.save, sortie };
  app.retryStart = { stageId: s.stageId, sortie, positions: new Map(players.map((u) => [u.defId, { ...u.pos }])) };
  persist(app); // ステージ開始時点を保存する
  beginBattle(s.battle);
  goTo(app, 'battle');
}

/**
 * 配置。仲間を押して動かす（置ける範囲の中だけ）。顔の枠と敵を押すと強さの札が開く。
 * 出撃を選べるステージでは「出撃を 選ぶ」で出撃の一覧を重ねる
 */
export const placementScene: Scene = {
  update(app, realDt) {
    if (app.session) tickEffects(app.session.effects, realDt);
  },

  draw(app, ctx, images) {
    if (app.session) drawPlacementScreen(app, app.session, ctx, images);
  },

  pointerDown(app, ev) {
    const s = app.session;
    if (!s) return;
    const { p } = ev;
    if (app.overlay) {
      overlayPointerDown(app, ev);
      return;
    }
    const battle = s.battle;
    const candidates = sortieCandidates(app.reg, battle.stage, app.save.members);
    const canChoose = canChooseSortie(battle.stage, candidates);
    if (canChoose && hitRect(SORTIE_BTN, p)) {
      const chosen = battle.units.filter((u) => u.side === 'player').map((u) => u.defId);
      openOverlay(app, newSortieOverlay(battle.stage, candidates, chosen));
      return;
    }
    if (hitRect(canChoose ? START_BTN : MESSAGE_BAR, p)) {
      startBattle(app);
      return;
    }
    if (s.pointerStart !== null) return; // 別の指のジェスチャが進行中は新しいジェスチャを始めない
    const portrait = portraitAt(s, p);
    if (portrait) {
      // 配置の場面の顔の枠は、強さを見る札を開く（選ぶ・動かすのはマップ上の仲間を押す）
      if (portrait.unit) openOverlay(app, { kind: 'card', card: cardFromUnit(app.reg, portrait.unit, null), back: null });
      return;
    }
    // 下パネルのタップはマップ操作に落とさない。マップの外を置き場所に解釈させない
    if (p.y >= BOTTOM_PANEL_Y) return;
    const startMap = logicalToMap(p);
    const uid = allyAt(app.reg, s, startMap);
    if (uid === null) {
      // 仲間に当たらず敵に当たったら、その敵の札を開く（敵は置ける範囲の外にいるので、移動の操作とぶつからない）
      const enemies = battle.units.filter((e) => e.side === 'enemy');
      const enemy = battle.units.find((u) => u.uid === pickUnit(enemies, startMap, undefined, (u) => unitBody(app.reg, u)));
      if (enemy) {
        const name = lookupDef(app.reg, enemy.defId)?.name;
        const count = stageEnemies(app.reg, battle.stage).find((e) => e.name === name)?.count ?? 1;
        openOverlay(app, { kind: 'card', card: cardFromUnit(app.reg, enemy, count), back: null });
        return;
      }
    }
    beginMapGesture(app, s, ev, startMap, uid);
  },

  pointerMove(app, ev) {
    if (app.overlay) {
      overlayPointerMove(app, ev);
      return;
    }
    if (app.session) moveMapPointer(app.session, ev);
  },

  pointerUp(app, ev) {
    if (app.overlay) {
      overlayPointerUp(app, ev);
      return;
    }
    const s = app.session;
    if (!s) return;
    const g = endMapPointer(s, ev);
    if (g === null) return;
    if (g.type === 'select') s.selected = g.uid;
    else if (g.type === 'deselect') s.selected = null;
    else if (g.type === 'moveUnit') placeUnit(s.battle, g.uid, g.dest);
  },

  pointerCancel(app, ev) {
    if (app.overlay) overlayPointerCancel(app, ev);
    if (app.session) cancelMapPointer(app.session, ev);
  },
};
