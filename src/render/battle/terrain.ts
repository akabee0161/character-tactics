import type { StageDef } from '../../engine/schema/stage';
import { oldTileImage } from '../../engine/schema/terrain';
import type { ImageCache } from '../images';
import type { BattleState } from '../../core/types';
import { allLoaded, imageFor } from '../images';
import { SUB } from '../terrain/field';
import { groundLayers } from '../terrain/ground-art';
import { groundShades, hasNewArt } from '../terrain/stand-art';
import { wallShade, wallTops } from '../terrain/wall-art';
import type { Stand } from '../terrain/stand-art';
import { flicker, lightSources } from '../lighting';
import type { LightSource } from '../lighting';
import { tileSide } from '../sprites';
import { mapToLogical } from '../viewport';
import { COLORS } from './palette';

// 地面はステージごとに 1 枚に描きためて使い回す（小マスごとに何枚も重ねるので、毎フレームは描かない）
const groundCache = new WeakMap<StageDef, HTMLCanvasElement>();

export function drawTerrain(ctx: CanvasRenderingContext2D, state: BattleState, images: ImageCache): void {
  const origin = mapToLogical({ x: 0, y: 0 });
  let ground = groundCache.get(state.stage);
  // 画像が読み終わる前に描きためると、欠けた地面が残る。それまでは毎回描く
  if (ground === undefined && allLoaded(images)) {
    ground = document.createElement('canvas');
    ground.width = state.grid.cols * state.grid.cell;
    ground.height = state.grid.rows * state.grid.cell;
    const gctx = ground.getContext('2d');
    if (gctx === null) ground = undefined;
    else {
      paintGround(gctx, state, images);
      groundCache.set(state.stage, ground);
    }
  }
  if (ground !== undefined) {
    ctx.drawImage(ground, origin.x, origin.y);
    return;
  }
  ctx.save();
  ctx.translate(origin.x, origin.y);
  paintGround(ctx, state, images);
  ctx.restore();
}

/** 地面をマップの座標（左上が 0,0）で描く */
function paintGround(ctx: CanvasRenderingContext2D, state: BattleState, images: ImageCache): void {
  const { grid, stage } = state;
  // 飾りは、となりの小マスの地面に上書きされないよう、地面を描き終えてから置く
  const deco: { image: CanvasImageSource; x: number; y: number }[] = [];
  for (let i = 0; i < grid.walkable.length; i++) {
    const cx = i % grid.cols;
    const cy = Math.floor(i / grid.cols);
    const x = cx * grid.cell;
    const y = cy * grid.cell;
    const ch = stage.mapRows[cy]?.[cx];
    const terrain = ch === undefined ? null : (stage.legend?.[ch]?.terrain ?? null);
    // legend の無いステージと、絵の読み込み前は単色
    const solid = (left: number, top: number, side: number): void => {
      ctx.fillStyle = grid.walkable[i] ? COLORS.ground : COLORS.rock;
      ctx.fillRect(left, top, side, side);
    };

    if (terrain !== null && hasNewArt(terrain)) {
      const per = grid.cell / SUB;
      for (let n = 0; n < per * per; n++) {
        const sx = cx * per + (n % per);
        const sy = cy * per + Math.floor(n / per);
        // 一部の絵だけが読めないときに透けないよう、先に単色を敷く
        solid(sx * SUB, sy * SUB, SUB);
        let drawn = false;
        for (const layer of groundLayers(stage, sx, sy)) {
          const image = imageFor(images, `${layer.art}.png`);
          if (image === null) continue;
          const lx = sx * SUB;
          const ly = sy * SUB;
          if (layer.deco) {
            deco.push({ image, x: lx + (layer.dx ?? 0), y: ly + (layer.dy ?? 0) });
            continue;
          }
          if (!drawn && layer.quarter !== undefined) continue; // 下の地面が描けないときは、ふちも描かない
          drawn = true;
          if (layer.half !== undefined) {
            const hx = layer.half === 'e' ? SUB / 2 : 0;
            ctx.drawImage(image, hx, 0, SUB / 2, SUB, lx + hx, ly, SUB / 2, SUB);
          } else if (layer.quarter === undefined) ctx.drawImage(image, lx, ly);
          else {
            const qx = layer.quarter.endsWith('e') ? SUB / 2 : 0;
            const qy = layer.quarter.startsWith('s') ? SUB / 2 : 0;
            ctx.drawImage(image, qx, qy, SUB / 2, SUB / 2, lx + qx, ly + qy, SUB / 2, SUB / 2);
          }
        }
      }
      continue;
    }

    // 新しい絵がまだ無い地形は、今の絵を敷く
    const tile = terrain === null ? null : imageFor(images, oldTileImage(terrain));
    const side = tile === null ? 0 : tileSide(tile);
    if (tile !== null && side > 0 && grid.cell % side === 0) {
      // タイルは拡大せず元の大きさで、1マスに per × per 枚並べる。キャラの絵（等倍）と画素の細かさをそろえるため
      const per = grid.cell / side;
      for (let ty = 0; ty < per; ty++) {
        for (let tx = 0; tx < per; tx++) {
          ctx.drawImage(tile, x + tx * side, y + ty * side, side, side);
        }
      }
      continue;
    }
    solid(x, y, grid.cell);
  }
  for (const d of deco) ctx.drawImage(d.image, d.x, d.y);
  paintWallShade(ctx, state);
  paintStandShades(ctx, stage);
}

/** 壁ぎわの影。物とユニットはこの後に描くので、かからない */
function paintWallShade(ctx: CanvasRenderingContext2D, state: BattleState): void {
  const { grid, stage } = state;
  const band = (x: number, y: number, w: number, h: number, alpha: number): void => {
    ctx.fillStyle = `rgba(20, 14, 30, ${alpha})`;
    ctx.fillRect(x, y, w, h);
  };
  for (let sy = 0; sy < (grid.rows * grid.cell) / SUB; sy++) {
    for (let sx = 0; sx < (grid.cols * grid.cell) / SUB; sx++) {
      const shade = wallShade(stage, sx, sy);
      const x = sx * SUB;
      const y = sy * SUB;
      if (shade.n) {
        band(x, y, SUB, 8, 0.38);
        band(x, y + 8, SUB, 6, 0.2);
      }
      if (shade.w) {
        band(x, y, 8, SUB, 0.28);
        band(x + 8, y, 5, SUB, 0.13);
      }
      if (shade.corner) {
        // 北の影（下へ 8+6px）と西の影（右へ 8+5px）をつなぐ角
        band(x, y, 8, 8, 0.28);
        band(x, y + 8, 8, 6, 0.2);
        band(x + 8, y, 5, 14, 0.13);
      }
    }
  }
}

/** 影の角を落とす。上下の 3 行を左右からこれだけ短くする（px） */
const SHADE_CORNER = [5, 2, 1];

/** 建物と野営地の物の足もとの影 */
function paintStandShades(ctx: CanvasRenderingContext2D, stage: StageDef): void {
  ctx.fillStyle = 'rgba(20, 14, 30, 0.3)';
  for (const { x, y, w, h } of groundShades(stage)) {
    for (let row = 0; row < h; row++) {
      const inset = SHADE_CORNER[Math.min(row, h - 1 - row)] ?? 0;
      ctx.fillRect(x + inset, y + row, w - inset * 2, 1);
    }
  }
}

/** 立っている物（木・茂み・岩）を描く。左右の余白へ葉を出さないよう、マップ（map の大きさ）の外は切り落とす */
export function drawStand(ctx: CanvasRenderingContext2D, stand: Stand, art: string, images: ImageCache, map: { w: number; h: number }): void {
  const image = imageFor(images, `${art}.png`) as HTMLImageElement | null;
  if (image === null) return;
  const left = stand.x - image.naturalWidth / 2;
  const top = stand.bottom - image.naturalHeight;
  const x0 = Math.max(0, left);
  const y0 = Math.max(0, top);
  const w = Math.min(map.w, left + image.naturalWidth) - x0;
  const h = Math.min(map.h, stand.bottom) - y0;
  if (w <= 0 || h <= 0) return;
  const origin = mapToLogical({ x: x0, y: y0 });
  ctx.drawImage(image, x0 - left, y0 - top, w, h, origin.x, origin.y, w, h);
}

// 暗い膜用のオフスクリーン。マップの大きさで1枚を使い回す（毎フレーム作り直さない）
let veil: HTMLCanvasElement | null = null;
const lightCache = new WeakMap<StageDef, LightSource[]>();

/** 壁の上の面に当てる明かりの強さ。床と同じ強さだと、明るい笠石が白く光って見える */
const WALL_TOP_LIGHT = 0.4;

/** 壁の上の面（tops）と、それ以外（rest。evenodd で使う）の形。毎フレーム作り直さない */
const partCache = new WeakMap<StageDef, { tops: Path2D; rest: Path2D }>();

function litParts(stage: StageDef, w: number, h: number): { tops: Path2D; rest: Path2D } {
  const cached = partCache.get(stage);
  if (cached !== undefined) return cached;
  const tops = new Path2D();
  for (const t of wallTops(stage)) tops.rect(t.x, t.y, t.w, t.h);
  const rest = new Path2D(tops);
  rest.rect(0, 0, w, h);
  const parts = { tops, rest };
  partCache.set(stage, parts);
  return parts;
}

/** 明かりを、壁の上の面の外は 1、上の面は弱い強さで描く。ctx の原点はマップの左上、(w, h) はマップの大きさ */
function litByPart(ctx: CanvasRenderingContext2D, stage: StageDef, w: number, h: number,
  paint: (strength: number) => void): void {
  const { tops, rest } = litParts(stage, w, h);
  ctx.save();
  ctx.clip(rest, 'evenodd');
  paint(1);
  ctx.restore();
  ctx.save();
  ctx.clip(tops);
  paint(WALL_TOP_LIGHT);
  ctx.restore();
}

/**
 * 暗いステージ（stage.darkness）の膜。マップの範囲だけを暗くし、明かりのまわりを放射状に抜く。
 * 明かりは輪の大きさと明るさだけが揺れる（絵は動かない）。揺れは戦闘の時計でなく実時間で、配置中も動く
 */
export function drawLighting(ctx: CanvasRenderingContext2D, state: BattleState, nowMs: number): void {
  const { stage, grid } = state;
  if (stage.darkness === undefined) return;
  const w = grid.cols * grid.cell;
  const h = grid.rows * grid.cell;
  if (veil === null) veil = document.createElement('canvas');
  if (veil.width !== w || veil.height !== h) {
    veil.width = w;
    veil.height = h;
  }
  const vctx = veil.getContext('2d');
  if (vctx === null) return;
  let lights = lightCache.get(stage);
  if (lights === undefined) {
    lights = lightSources(stage);
    lightCache.set(stage, lights);
  }

  vctx.globalCompositeOperation = 'source-over';
  vctx.clearRect(0, 0, w, h);
  vctx.fillStyle = `rgba(6, 8, 24, ${stage.darkness})`;
  vctx.fillRect(0, 0, w, h);
  vctx.globalCompositeOperation = 'destination-out';
  const flickers = lights.map((l) => flicker(l.radius, nowMs, Math.floor(l.y / grid.cell) * grid.cols + Math.floor(l.x / grid.cell)));
  litByPart(vctx, stage, w, h, (strength) => {
    lights.forEach((l, i) => {
      const f = flickers[i]!;
      const alpha = f.alpha * strength;
      const g = vctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, f.radius);
      g.addColorStop(0, `rgba(0, 0, 0, ${alpha})`);
      g.addColorStop(0.5, `rgba(0, 0, 0, ${alpha * 0.7})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      vctx.fillStyle = g;
      vctx.fillRect(l.x - f.radius, l.y - f.radius, f.radius * 2, f.radius * 2);
    });
  });

  const origin = mapToLogical({ x: 0, y: 0 });
  ctx.save();
  // 膜はマップの範囲だけ。上下のバーの領域にはかけない
  ctx.beginPath();
  ctx.rect(origin.x, origin.y, w, h);
  ctx.clip();
  ctx.drawImage(veil, origin.x, origin.y);
  // 明かりに暖色をうっすら足す
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(origin.x, origin.y);
  litByPart(ctx, stage, w, h, (strength) => {
    lights.forEach((l, i) => {
      const f = flickers[i]!;
      const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, f.radius);
      g.addColorStop(0, `rgba(255, 170, 70, ${0.16 * f.alpha * strength})`);
      g.addColorStop(1, 'rgba(255, 170, 70, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(l.x - f.radius, l.y - f.radius, f.radius * 2, f.radius * 2);
    });
  });
  ctx.restore();
}
