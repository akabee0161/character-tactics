import { toggleSortie } from '../../core/sortie';
import type { Vec2 } from '../../core/types';
import type { StageDef } from '../../engine/schema/stage';
import { hitRect } from './hit';
import { CARD_CLOSE_BTN, ENEMY_LIST_CLOSE_BTN, SORTIE_DECIDE_BTN, SORTIE_LIST_VIEW, STAT_CARD, enemyListBox, enemyListRow, sortieSlot, sortieStrengthHit, visitBox, visitCloseBtn, visitMemberSlot, visitVillageSlot } from './layout';
import type { StageEnemy, StatCard } from './stat-card';

/** 画面に重ねて出す物。重ねている間は、下の画面に入力が届かない */
export type Overlay =
  | { kind: 'card'; card: StatCard; back: Overlay | null }
  | { kind: 'enemies'; title: string; enemies: StageEnemy[]; cards: StatCard[] }
  | {
    kind: 'sortie'; stage: StageDef; candidates: string[]; chosen: string[]; refusal: SortieRefusal | null;
    /** 枠の並びを縦に送った量。16 人目からの候補を見るために送る */
    scrollY: number;
    /** 枠の並びを指で送っている途中の状態。離す・取り消されると null に戻る */
    drag: ScrollDrag | null;
  }
  /** クリアした村をたずねる。villageId が null なら村を選ぶ段、選んだ後は仲間（visitors）を選ぶ段 */
  | { kind: 'visit'; stage: StageDef; villageId: string | null; visitors: string[] };

/** 入れ外しを断った理由と時刻（描画の時計、ミリ秒）。上限なら人数の丸、外せない人ならその枠が、赤くなってゆれる */
export type SortieRefusal = { reason: 'full' | 'locked'; id: string; at: number };

/** 断ったときに横にゆらす長さ（ミリ秒） */
export const REFUSAL_SHAKE_MS = 300;

/** 断った直後のゆれの量（px）。REFUSAL_SHAKE_MS を過ぎたら 0 */
export function refusalShake(refusal: SortieRefusal, now: number): number {
  const t = (now - refusal.at) / REFUSAL_SHAKE_MS;
  return t < 0 || t >= 1 ? 0 : 7 * Math.sin(t * Math.PI * 4) * (1 - t);
}

/** 縦に送っている指。pointerId の指の動きだけを見る */
export type ScrollDrag = {
  pointerId: number; startX: number; startY: number; startScrollY: number;
  /** 一度でも TAP_SLOP を超えて動かしたか。超えたら、開始点へ戻して離してもタップにしない */
  moved: boolean;
};

export type SortieOverlay = Extract<Overlay, { kind: 'sortie' }>;

export type VisitOverlay = Extract<Overlay, { kind: 'visit' }>;

/** 村をたずねる画面を開いた直後。村が 1 つなら、すぐ仲間を選ぶ */
export function newVisitOverlay(stage: StageDef, visitors: string[]): VisitOverlay {
  return { kind: 'visit', stage, villageId: stage.villages.length === 1 ? stage.villages[0]!.id : null, visitors };
}

/** 開いた直後の出撃の一覧。送っていない・断りなし */
export function newSortieOverlay(stage: StageDef, candidates: string[], chosen: string[]): SortieOverlay {
  return { kind: 'sortie', stage, candidates, chosen, refusal: null, scrollY: 0, drag: null };
}

export type OverlayTap =
  | { type: 'close' } | { type: 'open'; card: StatCard } | { type: 'none' }
  | { type: 'toggle'; id: string } | { type: 'strength'; id: string } | { type: 'decide' }
  | { type: 'village'; id: string } | { type: 'visitor'; id: string };

export function overlayTap(o: Overlay, p: Vec2): OverlayTap {
  if (o.kind === 'card') {
    if (hitRect(CARD_CLOSE_BTN, p) || !hitRect(STAT_CARD, p)) return { type: 'close' };
    return { type: 'none' };
  }
  if (o.kind === 'sortie') {
    // 一覧の外を押しても閉じない（選び直しが消えるため）。閉じるのは「決める」だけ
    if (hitRect(SORTIE_DECIDE_BTN, p)) return o.chosen.length === 0 ? { type: 'none' } : { type: 'decide' };
    // 枠の並びは見える範囲の中だけ押せる（送り出されて見えない枠は押せない）
    if (!hitRect(SORTIE_LIST_VIEW, p)) return { type: 'none' };
    for (let i = 0; i < o.candidates.length; i++) {
      const slot = sortieSlot(i, o.scrollY);
      if (hitRect(sortieStrengthHit(slot), p)) return { type: 'strength', id: o.candidates[i]! };
      if (hitRect(slot, p)) return { type: 'toggle', id: o.candidates[i]! };
    }
    return { type: 'none' };
  }
  if (o.kind === 'visit') {
    const box = visitBox(o.villageId === null);
    if (hitRect(visitCloseBtn(box), p) || !hitRect(box, p)) return { type: 'close' };
    if (o.villageId === null) {
      const v = o.stage.villages.find((_, i, all) => hitRect(visitVillageSlot(i, all.length), p));
      return v === undefined ? { type: 'none' } : { type: 'village', id: v.id };
    }
    const id = o.visitors.find((_, i) => hitRect(visitMemberSlot(i), p));
    return id === undefined ? { type: 'none' } : { type: 'visitor', id };
  }
  if (hitRect(ENEMY_LIST_CLOSE_BTN, p) || !hitRect(enemyListBox(o.cards.length), p)) return { type: 'close' };
  for (let i = 0; i < o.cards.length; i++) {
    if (hitRect(enemyListRow(i), p)) return { type: 'open', card: o.cards[i]! };
  }
  return { type: 'none' };
}

/** 一覧で枠を押したときの結果。断られたら選んだ内容は変えず、理由を refusal に残す。入れ外しができたら消す。now は描画の時計 */
export function applySortieToggle(o: SortieOverlay, id: string, now: number): SortieOverlay {
  const r = toggleSortie(o.stage, o.chosen, id, o.candidates);
  return { ...o, chosen: r.chosen, refusal: r.refusal === null ? null : { reason: r.refusal, id, at: now } };
}

/** 閉じた後に残る物。カードを閉じたら、開いた元の一覧（敵の一覧・出撃の一覧）へ、仲間を選ぶ段を閉じたら村を選ぶ段へ戻る */
export function closeOverlay(o: Overlay): Overlay | null {
  if (o.kind === 'visit' && o.villageId !== null && o.stage.villages.length > 1) return { ...o, villageId: null };
  return o.kind === 'card' ? o.back : null;
}
