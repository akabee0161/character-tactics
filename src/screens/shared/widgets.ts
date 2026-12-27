import type { Rect } from '../../core/types';
import type { IconName } from '../../engine/schema/icon-names';
import type { ImageCache } from '../../render/images';
import { drawInline } from '../../render/inline';
import type { InlineEnv, InlinePart } from '../../render/inline';
import type { Registry } from '../../engine/registry';
import { LOGICAL_H, LOGICAL_W } from '../../render/viewport';

/** 画面の描画で共通に使う、色・枠・ボタン・背景の塗り */

/** 文字と枠の線の色 */
export const INK = '#f2efe4';
/** 目立たせる色（選んでいる・上がった・次に行く所） */
export const GOLD = '#ffd479';
/** 控えめな色 */
export const MUTED = '#9fb3c4';
/** 枠の中の既定の塗り */
export const PANEL = 'rgba(16, 24, 32, 0.88)';

export function panel(ctx: CanvasRenderingContext2D, r: Rect, fill = PANEL): void {
  ctx.fillStyle = fill;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
}

/** 角の丸い枠 */
export function roundPanel(ctx: CanvasRenderingContext2D, r: Rect, fill: string, border = INK, lineWidth = 2, radius = 10): void {
  const h = lineWidth / 2;
  ctx.beginPath();
  ctx.roundRect(r.x + h, r.y + h, r.w - lineWidth, r.h - lineWidth, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

/**
 * ボタンの見た目。main は一番押してほしいボタン（金色）、quiet は控えめ、off は押せない。
 * 紺（normal）と灰（off）は並べないと区別がつかないので、押してほしいボタンは金色で塗る
 */
export type ButtonStyle = 'normal' | 'main' | 'quiet' | 'off';
const BUTTON_COLORS: Record<ButtonStyle, { fill: string; border: string; ink: string }> = {
  normal: { fill: '#2c4a63', border: INK, ink: INK },
  main: { fill: GOLD, border: INK, ink: '#1a1a1a' },
  quiet: { fill: '#18222c', border: '#5a6673', ink: INK },
  off: { fill: '#2a2f35', border: '#39444e', ink: '#78808a' },
};

/** ボタンの中身。色を書かなければボタンの色になる */
export type ButtonPart = { icon: IconName; size: number; color?: string } | { text: string; px: number; color?: string };

/** 絵（と、残すと決めた短い言葉）を中央に並べたボタン */
export function iconButton(
  ctx: CanvasRenderingContext2D, env: InlineEnv, r: Rect, parts: readonly ButtonPart[], style: ButtonStyle = 'normal',
): void {
  const c = BUTTON_COLORS[style];
  roundPanel(ctx, r, c.fill, c.border);
  const filled = parts.map((p) => ({ ...p, color: p.color ?? c.ink }) as InlinePart);
  drawInline(ctx, env, filled, { x: r.x + r.w / 2, cy: r.y + r.h / 2, gap: 12, align: 'center', maxW: r.w - 12 });
}

/** 右上の ×（カード・敵の一覧を閉じる） */
export function closeButton(ctx: CanvasRenderingContext2D, env: InlineEnv, r: Rect): void {
  iconButton(ctx, env, r, [{ icon: 'close', size: 28 }]);
}

/** 音のあり・なし。消えているときは × の付いた絵と暗い色 */
export function soundButton(ctx: CanvasRenderingContext2D, env: InlineEnv, r: Rect, on: boolean): void {
  iconButton(ctx, env, r, [{ icon: on ? 'soundOn' : 'soundOff', size: 36 }], on ? 'normal' : 'quiet');
}

/** drawInline に渡す物をまとめる */
export function envOf(reg: Registry, images: ImageCache): InlineEnv {
  return { reg, images };
}

/** 画面全体を背景の色で塗る */
export function clear(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#101820';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
}

/** 重ねる物の下の画面を暗くする */
export function dimScreen(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = 'rgba(8, 12, 16, 0.72)';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
}
