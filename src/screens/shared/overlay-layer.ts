import { sortieProgress } from '../../core/sortie';
import { rebuildForSortie, statsForLevel } from '../../core/state';
import type { Vec2 } from '../../core/types';
import type { StageDef } from '../../engine/schema/stage';
import { nowMs } from '../../render/clock';
import type { ImageCache } from '../../render/images';
import { drawEnemyList, drawSortieList, drawStatCard } from './card-view';
import { hitRect } from './hit';
import { CARD_CLOSE_BTN, SORTIE_LIST_VIEW, sortieScrollMax } from './layout';
import { clampScroll, isTap } from './scroll';
import type { PointerIn } from './scene';
import { applySortieToggle, closeOverlay, overlayTap } from './overlay';
import type { Overlay, SortieOverlay } from './overlay';
import { drawVisit } from './visit-view';
import { startStoryTalk } from '../story-talk/scene';
import { pickVisitTalk, visitKey } from '../../core/dialogue';
import { talkContextOf, visitCaller } from '../../save/progression';
import { cardFromDef } from './stat-card';
import type { StatCard } from './stat-card';
import type { App } from './app';

/**
 * 札・敵の一覧・出撃の一覧を重ねる層。ステージ選択・配置・結果の 3 画面が使う。
 * 重ねている間は、下の画面に入力が届かない（各画面の pointerDown が先にここへ渡す）
 */

/**
 * 重ねる物を開く。開いたとき、進行中のドラッグ（ステージ一覧のスクロール・マップの操作）は終える。
 * 終えないと、別の指で押した下で、最初の指のドラッグが動き続ける。重ねる物を開くところはすべてここを通す
 */
export function openOverlay(app: App, o: Overlay): void {
  app.overlay = o;
  app.select.drag = null;
  if (app.session) {
    app.session.pointerStart = null;
    app.session.dragMap = null;
  }
}

/** 出撃の一覧の虫めがねで開くカード。出撃の候補の今の進行（レベル・能力の加算）から出す */
export function sortieCard(app: App, stage: StageDef, id: string): StatCard {
  const def = app.reg.units.get(id)!;
  const p = sortieProgress(stage, app.save, id);
  return { ...cardFromDef(app.reg, id, statsForLevel(def, p.level, app.reg.growth.hpScale, p.bonus)), level: p.level };
}

/** 「決める」。選んだ内容が今の場と同じなら閉じるだけ。違えば、選んだ内容で戦いの状態を作り直す */
export function decideSortie(app: App, o: SortieOverlay): void {
  const s = app.session;
  if (!s) return;
  const onField = s.battle.units.filter((u) => u.side === 'player');
  const same = onField.length === o.chosen.length && onField.every((u) => o.chosen.includes(u.defId));
  if (!same) {
    const kept = new Map<string, Vec2>(onField.map((u) => [u.defId, { ...u.pos }]));
    s.battle = rebuildForSortie(app.reg, o.stage, app.save, s.seed, o.chosen, kept);
    s.selected = null;
  }
  app.overlay = null;
}

/** 戦わずに村をたずねる。会話だけで、効果は起きない */
function startVisit(app: App, stage: StageDef, villageId: string): void {
  const ctx = talkContextOf(app.reg, app.save);
  const caller = visitCaller(app.reg, app.save, stage, villageId);
  const lines = pickVisitTalk(app.reg, stage, villageId, caller, ctx);
  if (lines.length > 0) startStoryTalk(app, lines, visitKey(stage, villageId, caller, ctx));
}

/** 家のボタン。村が 1 つならすぐ会話、2 つ以上なら村人を選ぶ画面を開く */
export function openVisit(app: App, stage: StageDef): void {
  if (stage.villages.length === 1) startVisit(app, stage, stage.villages[0]!.id);
  else openOverlay(app, { kind: 'visit', stage });
}

/** 重ねている物の上を押したときの処理 */
export function tapOverlay(app: App, p: Vec2): void {
  const overlay = app.overlay;
  if (!overlay) return;
  const t = overlayTap(overlay, p);
  if (t.type === 'close') app.overlay = closeOverlay(overlay);
  else if (t.type === 'open') openOverlay(app, { kind: 'card', card: t.card, back: overlay });
  else if (overlay.kind === 'visit') {
    if (t.type === 'village') startVisit(app, overlay.stage, t.id);
  } else if (overlay.kind === 'sortie') {
    if (t.type === 'toggle') app.overlay = applySortieToggle(overlay, t.id, nowMs());
    else if (t.type === 'strength') openOverlay(app, { kind: 'card', card: sortieCard(app, overlay.stage, t.id), back: overlay });
    else if (t.type === 'decide') decideSortie(app, overlay);
  }
}

/**
 * 重ねている物への指の入力。出撃の一覧の枠の並びだけは縦に送れるので、押した指を覚えておき、
 * ほとんど動かさずに離したら押したことにする（ステージ選択の一覧と同じ TAP_SLOP）。
 * それ以外の場所（「決める」・カード・敵の一覧）は押した時点で処理する
 */
export function overlayPointerDown(app: App, { p, pointerId }: PointerIn): void {
  const o = app.overlay;
  if (!o) return;
  if (o.kind === 'sortie' && hitRect(SORTIE_LIST_VIEW, p)) {
    // 1 本目の指で送っている間は、2 本目の指で新しい操作を始めない
    if (o.drag !== null) return;
    app.overlay = { ...o, drag: { pointerId, startX: p.x, startY: p.y, startScrollY: o.scrollY, moved: false } };
    app.services.capture(pointerId);
    return;
  }
  tapOverlay(app, p);
}

export function overlayPointerMove(app: App, { p, pointerId }: PointerIn): void {
  const o = app.overlay;
  if (o?.kind !== 'sortie' || o.drag === null || o.drag.pointerId !== pointerId) return;
  const scrollY = clampScroll(o.drag.startScrollY - (p.y - o.drag.startY), sortieScrollMax(o.candidates.length));
  app.overlay = { ...o, scrollY, drag: { ...o.drag, moved: o.drag.moved || !isTap(p.y - o.drag.startY, p.x - o.drag.startX) } };
}

export function overlayPointerUp(app: App, { p, pointerId }: PointerIn): void {
  const o = app.overlay;
  if (o?.kind !== 'sortie' || o.drag === null || o.drag.pointerId !== pointerId) return;
  const { startX, startY, moved } = o.drag;
  app.overlay = { ...o, drag: null };
  // ほとんど動いていなければ押したとみなす。動いていれば送りだった
  if (!moved && isTap(p.y - startY, p.x - startX)) tapOverlay(app, p);
}

export function overlayPointerCancel(app: App, { pointerId }: PointerIn): void {
  const o = app.overlay;
  if (o?.kind === 'sortie' && o.drag?.pointerId === pointerId) app.overlay = { ...o, drag: null };
}

export function drawOverlay(app: App, ctx: CanvasRenderingContext2D, images: ImageCache): void {
  const overlay = app.overlay;
  if (!overlay) return;
  if (overlay.kind === 'card') drawStatCard(ctx, app.reg, overlay.card, images, CARD_CLOSE_BTN);
  else if (overlay.kind === 'sortie') {
    const stage = overlay.stage;
    drawSortieList(ctx, app.reg, overlay, (id) => sortieProgress(stage, app.save, id).level, images);
  } else if (overlay.kind === 'visit') drawVisit(ctx, app.reg, app.save, overlay, images);
  else drawEnemyList(ctx, app.reg, overlay, images);
}
