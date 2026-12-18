import { MAX_PARTY } from '../../core/constants';
import { resolveMoveDest } from '../../core/field';
import { playerUnits } from '../../core/sim';
import { canPlaceAt } from '../../core/state';
import type { Unit, Vec2 } from '../../core/types';
import { lookupDef } from '../../engine/registry';
import type { Registry } from '../../engine/registry';
import { drawDragPreview } from '../../render/battle/drag-preview';
import { UNIT_R } from '../../render/battle/units';
import type { ImageCache } from '../../render/images';
import { bodyCenter } from '../../render/sprites';
import { logicalToMap } from '../../render/viewport';
import { hitRect, pickUnit } from './hit';
import { resolveMapGesture } from './input';
import type { MapGesture } from './input';
import { portraitSlot } from './layout';
import type { App } from './app';
import type { PointerIn } from './scene';
import type { BattleSession } from './session';

/**
 * マップの上の指の操作。配置と戦闘の画面が使う。
 * 1 本の指のジェスチャ（session.pointerStart）が進んでいる間は、別の指で新しいジェスチャを始めない
 */

/** タップの判定に使う絵の中心（マップ座標）。足元より下の何も無い所で掴めないようにする */
export function unitBody(reg: Registry, u: Unit): Vec2 {
  const def = lookupDef(reg, u.defId);
  return def ? bodyCenter(u.pos, def, UNIT_R) : u.pos;
}

/** 押した点にいる仲間の uid。いなければ null */
export function allyAt(reg: Registry, s: BattleSession, mapPoint: Vec2): string | null {
  return pickUnit(playerUnits(s.battle), mapPoint, undefined, (u) => unitBody(reg, u));
}

/**
 * 下の帯の顔の枠を押したか。押していなければ null、押していれば { unit }（空きの枠・倒れた仲間なら unit は null）。
 * 下の帯（drawBottomBar）と同じ、倒れた仲間も含む並びで数える。playerUnits() は倒れた仲間を除いて数え直すので、
 * これと混ぜると顔の見た目と押した相手がずれる
 */
export function portraitAt(s: BattleSession, p: Vec2): { unit: Unit | null } | null {
  const portraitUnits = s.battle.units.filter((u) => u.side === 'player').slice(0, MAX_PARTY);
  for (let i = 0; i < MAX_PARTY; i++) {
    if (!hitRect(portraitSlot(i), p)) continue;
    const unit = portraitUnits[i];
    return { unit: unit && !unit.retired ? unit : null };
  }
  return null;
}

/** マップの上でジェスチャを始める。uid は掴んだ仲間（地面なら null） */
export function beginMapGesture(app: App, s: BattleSession, ev: PointerIn, startMap: Vec2, uid: string | null): void {
  s.pointerStart = { uid, startMap, wasSelected: uid !== null && s.selected === uid, pointerId: ev.pointerId };
  s.dragMap = startMap;
  app.services.capture(ev.pointerId);
  // 掴んだ時点で見た目に反映する。解除は指を離したときに決める
  if (uid !== null) s.selected = uid;
}

export function moveMapPointer(s: BattleSession, ev: PointerIn): void {
  if (!s.pointerStart || ev.pointerId !== s.pointerStart.pointerId) return;
  s.dragMap = logicalToMap(ev.p);
}

/** ジェスチャを始めた指を離した。そのジェスチャの意味を返す（ほかの指なら null） */
export function endMapPointer(s: BattleSession, ev: PointerIn): MapGesture | null {
  const start = s.pointerStart;
  if (!start || ev.pointerId !== start.pointerId) return null;
  s.pointerStart = null;
  s.dragMap = null;
  return resolveMapGesture(start, logicalToMap(ev.p), s.selected);
}

export function cancelMapPointer(s: BattleSession, ev: PointerIn): void {
  if (!s.pointerStart || ev.pointerId !== s.pointerStart.pointerId) return;
  s.pointerStart = null;
  s.dragMap = null;
}

/** 仲間を引いている間の、離したときの行き先の予告 */
export function drawMapDragPreview(app: App, s: BattleSession, ctx: CanvasRenderingContext2D, images: ImageCache): void {
  const dragUid = s.pointerStart?.uid ?? null;
  if (dragUid === null || s.dragMap === null) return;
  const battle = s.battle;
  const unit = battle.units.find((u) => u.uid === dragUid)!;
  if (app.scene === 'placement') {
    const blocked = !canPlaceAt(battle.stage, battle.grid, s.dragMap);
    drawDragPreview(ctx, app.reg, unit.pos, s.dragMap, unit.defId, blocked, images);
  } else {
    // 戦闘中は、歩けない場所でも最寄りの歩けるマスへ置き換えて進む。離したときの行き先を見せる
    const dest = resolveMoveDest(battle.grid, unit.pos, s.dragMap);
    drawDragPreview(ctx, app.reg, unit.pos, dest ?? s.dragMap, unit.defId, dest === null, images);
  }
}
