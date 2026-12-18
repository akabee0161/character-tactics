import type { Rect } from '../../core/types';
import { nowMs } from '../../render/clock';
import { maxScroll } from './scroll';

/**
 * 縦に送れる一覧の印（右端のバーと、続きがある向きの「∨」「∧」）。
 * 出さないと、画面に収まっている数が全部だと思われる。収まりきっているときは何も出さない。
 * 文字は使わず、印だけで示す（ステージ選択の仲間の一覧・出撃の一覧）
 */

const GOLD = '#ffd479';

/** 右端のバー。view の右端から 10px の所に、つまみの大きさで量を示す */
export function drawScrollBar(ctx: CanvasRenderingContext2D, view: Rect, contentH: number, scrollY: number): void {
  const max = maxScroll(contentH, view.h);
  if (max <= 0) return;
  const trackX = view.x + view.w - 10;
  const thumbH = Math.max(40, (view.h * view.h) / contentH);
  const thumbY = view.y + (view.h - thumbH) * (scrollY / max);
  ctx.fillStyle = 'rgba(242, 239, 228, 0.18)';
  ctx.fillRect(trackX, view.y, 4, view.h);
  ctx.fillStyle = 'rgba(242, 239, 228, 0.55)';
  ctx.fillRect(trackX, thumbY, 4, thumbH);
}

/**
 * 下に続きがあれば下端に「∨」、上へ戻れれば上端に「∧」を、見える範囲の中央に出す。max は送れる最大の量。
 * 印は 0〜4px ゆっくり下へ揺れる（承認した見本どおり）。時計は描画の時計（?shot では決まった値）
 */
export function drawMoreChevrons(ctx: CanvasRenderingContext2D, view: Rect, max: number, scrollY: number): void {
  if (max <= 0) return;
  const cx = view.x + view.w / 2;
  const bob = 2 + 2 * Math.sin(nowMs() / 190);
  ctx.save();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (scrollY < max - 1) {
    const y = view.y + view.h - 16 + bob;
    ctx.beginPath();
    ctx.moveTo(cx - 11, y);
    ctx.lineTo(cx, y + 10);
    ctx.lineTo(cx + 11, y);
    ctx.stroke();
  }
  if (scrollY > 1) {
    const y = view.y + 6 + bob;
    ctx.beginPath();
    ctx.moveTo(cx - 11, y + 10);
    ctx.lineTo(cx, y);
    ctx.lineTo(cx + 11, y + 10);
    ctx.stroke();
  }
  ctx.restore();
}
