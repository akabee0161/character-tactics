import type { IconName } from '../engine/schema/icon-names';
import { lookupSpeaker } from '../engine/registry';
import type { Registry } from '../engine/registry';
import type { ChipIcon } from '../engine/schema/data-files';
import { drawIcon } from './icons';
import { imageFor } from './images';
import type { ImageCache } from './images';
import { drawFace } from './sprites';

/** 横 1 列に並べる絵と文字。札・ボタン・カードの行を、同じ並べ方で描く */
export type InlinePart =
  | { icon: IconName; size: number; color: string }
  /** クラスの絵（`bow` → role-bow.png） */
  | { role: string; size: number }
  | { text: string; px: number; color: string; bold?: boolean }
  /** 顔（仲間・敵・村人）。round は丸く切る、ring は縁の色 */
  | { face: string; size: number; round?: boolean; ring?: string }
  /** 棒。ratio は 0〜1 */
  | { bar: number; w: number; h: number; color: string };

export type InlineEnv = { reg: Registry; images: ImageCache };

function fontOf(p: Extract<InlinePart, { text: string }>): string {
  return `${p.bold ? 'bold ' : ''}${p.px}px sans-serif`;
}

function widthOf(ctx: CanvasRenderingContext2D, p: InlinePart): number {
  if ('text' in p) {
    ctx.font = fontOf(p);
    return ctx.measureText(p.text).width;
  }
  return 'bar' in p ? p.w : p.size;
}

/** 並べたときの幅 */
export function inlineWidth(ctx: CanvasRenderingContext2D, parts: readonly InlinePart[], gap: number): number {
  return parts.reduce((w, p) => w + widthOf(ctx, p), 0) + gap * Math.max(0, parts.length - 1);
}

/**
 * 並べて描く。x は align の基準（左端・中央・右端）、cy は縦の中心。
 * maxW を超えるときは、はみ出さないよう全体を縮める
 */
export function drawInline(
  ctx: CanvasRenderingContext2D, env: InlineEnv, parts: readonly InlinePart[],
  at: { x: number; cy: number; gap?: number; align?: 'left' | 'center' | 'right'; maxW?: number },
): void {
  const gap = at.gap ?? 8;
  const total = inlineWidth(ctx, parts, gap);
  const k = at.maxW !== undefined && total > at.maxW ? at.maxW / total : 1;
  const w = total * k;
  ctx.save();
  ctx.translate(at.align === 'center' ? at.x - w / 2 : at.align === 'right' ? at.x - w : at.x, at.cy);
  ctx.scale(k, k);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let x = 0;
  for (const p of parts) {
    drawPart(ctx, env, p, x);
    x += widthOf(ctx, p) + gap;
  }
  ctx.restore();
}

function drawPart(ctx: CanvasRenderingContext2D, env: InlineEnv, p: InlinePart, x: number): void {
  if ('icon' in p) {
    drawIcon(ctx, p.icon, x, -p.size / 2, p.size, p.color);
  } else if ('role' in p) {
    const img = imageFor(env.images, `role-${p.role}.png`);
    if (img !== null) ctx.drawImage(img, x, -p.size / 2, p.size, p.size);
  } else if ('text' in p) {
    ctx.fillStyle = p.color;
    ctx.font = fontOf(p);
    ctx.fillText(p.text, x, 1);
  } else if ('bar' in p) {
    drawBar(ctx, { x, y: -p.h / 2, w: p.w, h: p.h }, p.bar, p.color);
  } else {
    const def = lookupSpeaker(env.reg, p.face);
    if (!def) return;
    const r = p.size / 2;
    ctx.save();
    ctx.beginPath();
    if (p.round) ctx.arc(x + r, 0, r, 0, Math.PI * 2);
    else ctx.roundRect(x, -r, p.size, p.size, p.size * 0.15);
    if (p.ring !== undefined) {
      ctx.strokeStyle = p.ring;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.clip();
    drawFace(ctx, { x: x + r, y: 0 }, r, def, env.images);
    ctx.restore();
  }
}

/** 角の丸い棒。ratio は 0〜1 */
export function drawBar(
  ctx: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, ratio: number, color: string,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, Math.min(4, r.h / 2));
  ctx.clip();
  ctx.fillStyle = '#2a3642';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = color;
  ctx.fillRect(r.x, r.y, r.w * Math.min(1, Math.max(0, ratio)), r.h);
  ctx.restore();
}

/** 記号の絵の色。同じ物は、技の記号でもカードの行でも同じ色にする */
const CHIP_COLOR: Partial<Record<IconName, string>> = {
  sword: '#ff9a7a', fire: '#ff9a7a', heart: '#ff9a9a', shield: '#8fc3f0', halfShield: '#8fc3f0', brokenShield: '#8fc3f0', ward: '#c8a2ff',
};
const INK = '#f2efe4';

/** 記号 1 つ（絵と、あれば横の短い文字）を、並べる部品に直す */
export function chipParts(icon: ChipIcon, text = '', size = 24): InlinePart[] {
  if (icon.startsWith('role:')) {
    return [{ role: icon.slice('role:'.length), size: 32 }, ...(text === '' ? [] : [{ text, px: 20, color: INK }])];
  }
  const name = icon as IconName;
  const color = CHIP_COLOR[name] ?? INK;
  return [{ icon: name, size, color }, ...(text === '' ? [] : [{ text, px: 20, color }])];
}
