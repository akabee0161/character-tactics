import { imageFor } from './images';
import type { ImageCache } from './images';
import type { AnimFrame } from './anim';
import type { Sprites } from '../engine/schema/sprites';
import type { Vec2 } from '../core/types';
import type { Rect } from '../core/types';

/**
 * 顔の枠の直径。顔は 64px のドット絵で、大きい枠（会話・セリフ欄）は等倍、
 * 小さい枠（仲間一覧・リザルト・下のバー）は半分で描く（README「アセットの大きさの規約」）
 */
export const FACE_PX = { large: 64, small: 32, panel: 40 } as const;

/** 描画に要るぶんだけ。UnitDef / EnemyDef のどちらでも渡せる */
export type SpriteDef = { color: string; role: string; sprites: Sprites };

function circle(ctx: CanvasRenderingContext2D, c: Vec2, radius: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * 縮小して描くときだけぼかす。64px の顔を 32px の枠に出すと、最近傍では1画素おきに間引かれて
 * 1px の線が抜ける。ちょうど半分なら2×2画素の平均になり形が残る。等倍と拡大はドット絵のまま
 */
export function smoothFor(srcPx: number, destPx: number): boolean {
  return destPx < srcPx;
}

/**
 * 画像とプレースホルダの分岐はこの中だけに置く。呼び出し側で分けると、
 * 片方だけ位置がずれる事故が必ず起きる。
 * 画像は直径 2*radius の正方形に収める。丸くしたいならアセット側でそう描く
 */
function drawSquareOrCircle(
  ctx: CanvasRenderingContext2D,
  c: Vec2,
  radius: number,
  color: string,
  img: CanvasImageSource | null,
): void {
  if (img === null) {
    circle(ctx, c, radius, color);
    return;
  }
  const size = radius * 2;
  const srcPx = 'naturalWidth' in img ? img.naturalWidth : size;
  const prev = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = smoothFor(srcPx, size);
  ctx.drawImage(img, c.x - radius, c.y - radius, size, size);
  // マップのドット絵までぼけないよう、必ず元に戻す
  ctx.imageSmoothingEnabled = prev;
}

/**
 * 描く大きさ（px）に合う顔の画像名。FACE_PX.panel（40px）以下の枠には小さい顔（顔のアップ）、
 * それより大きい枠には大きい顔（頭の全体）を使う。小さい顔が無ければ大きい顔を使う。
 * 呼び出し側に分岐を置くと付け忘れが起きるので、drawFace の中だけで選ぶ
 */
export function faceImageFor(sprites: Pick<Sprites, 'face' | 'faceSmall'>, sizePx: number): string | null {
  if (sizePx <= FACE_PX.panel && sprites.faceSmall !== null) return sprites.faceSmall;
  return sprites.face;
}

export function drawFace(
  ctx: CanvasRenderingContext2D, center: Vec2, radius: number,
  def: SpriteDef, images: ImageCache,
): void {
  drawSquareOrCircle(ctx, center, radius, def.color, imageFor(images, faceImageFor(def.sprites, radius * 2)));
}

/**
 * シートがあるときの描画サイズは frame から決まる（等倍）。
 * radius は丸フォールバック専用で、シートがあるときは使わない
 */
export function drawMapUnit(
  ctx: CanvasRenderingContext2D, center: Vec2, radius: number,
  def: SpriteDef, images: ImageCache, frame: AnimFrame,
): void {
  const sheet = def.sprites.map;
  if (sheet === null) {
    circle(ctx, center, radius, def.color);
    return;
  }
  const img = imageFor(images, sheet.sheet);
  if (img === null) {
    circle(ctx, center, radius, def.color);
    return;
  }
  const s = sheet.frame;
  ctx.drawImage(
    img, frame.col * s, frame.row * s, s, s,
    Math.round(center.x - s / 2), Math.round(center.y - s / 2), s, s,
  );
}

/** クラス。画像が無ければ role の文字を出す */
export function drawRoleBadge(
  ctx: CanvasRenderingContext2D, rect: Rect, def: SpriteDef, images: ImageCache,
): void {
  const img = imageFor(images, def.sprites.role);
  if (img === null) {
    ctx.fillStyle = '#ffd479';
    ctx.font = '14px sans-serif';
    // 長い役割名が枠（rect の幅）からはみ出さないよう、maxWidth で縮める
    ctx.fillText(def.role, rect.x, rect.y + 18, rect.w);
    return;
  }
  ctx.drawImage(img, rect.x, rect.y, rect.h, rect.h);
}

/**
 * 実際に描く大きさの半分。HPバー・はた・リングの基準にする。
 * 画像の読み込み待ちでも同じ値を返す（読み終わった瞬間に位置が跳ねないように）
 */
export function drawHalf(def: SpriteDef, fallback: number): number {
  return def.sprites.map === null ? fallback : def.sprites.map.frame / 2;
}

/** 足元の行は、コマの下端から何 px 上か。pixel-asset-forge の unit 規約（32px のコマで y=30）に合わせる */
export const FOOT_INSET = 2;

/** タイルとして描ける画像の一辺。1マス（32px）を割り切る大きさだけ（README「アセットの大きさの規約」） */
export const TILE_SIDES: readonly number[] = [16, 32];

/**
 * タイル画像の一辺。正方形でないか、TILE_SIDES に無い大きさ（読み込み前の 0 を含む）なら 0 を返し、
 * 呼び出し側は単色で描く（正方形に引き伸ばして描かない）
 */
export function tileSide(img: CanvasImageSource): number {
  const w = 'naturalWidth' in img ? img.naturalWidth : 0;
  const h = 'naturalHeight' in img ? img.naturalHeight : 0;
  return w === h && TILE_SIDES.includes(w) ? w : 0;
}

/**
 * ユニットの位置（足元）から、絵の中心を求める。
 * シートがあれば足元の行（frame - FOOT_INSET）が feet に来るように、
 * シートが無ければ丸の下端が feet に来るようにする。
 * HPバー・旗・リングなど、絵に付いて回るものはこの点を基準に置く
 */
export function bodyCenter(feet: Vec2, def: SpriteDef, fallback: number): Vec2 {
  const lift = def.sprites.map === null ? fallback : def.sprites.map.frame / 2 - FOOT_INSET;
  return { x: feet.x, y: feet.y - lift };
}
