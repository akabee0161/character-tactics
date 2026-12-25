import type { StageDef } from '../../engine/schema/stage';
import { oldTileImage } from '../../engine/schema/terrain';
import type { ImageCache } from '../images';
import type { BattleState } from '../../core/types';
import { imageFor } from '../images';
import { flicker, lightSources } from '../lighting';
import type { LightSource } from '../lighting';
import { tileSide } from '../sprites';
import { mapToLogical } from '../viewport';
import { COLORS } from './palette';

export function drawTerrain(ctx: CanvasRenderingContext2D, state: BattleState, images: ImageCache): void {
  const { grid, stage } = state;
  for (let i = 0; i < grid.walkable.length; i++) {
    const cx = i % grid.cols;
    const cy = Math.floor(i / grid.cols);
    const p = mapToLogical({ x: cx * grid.cell, y: cy * grid.cell });
    const ch = stage.mapRows[cy]?.[cx];
    const terrain = ch === undefined ? null : (stage.legend?.[ch]?.terrain ?? null);
    const tile = terrain === null ? null : imageFor(images, oldTileImage(terrain));
    const side = tile === null ? 0 : tileSide(tile);
    if (tile !== null && side > 0 && grid.cell % side === 0) {
      // タイルは拡大せず元の大きさで、1マスに per × per 枚並べる。キャラの絵（等倍）と画素の細かさをそろえるため
      const per = grid.cell / side;
      for (let ty = 0; ty < per; ty++) {
        for (let tx = 0; tx < per; tx++) {
          ctx.drawImage(tile, p.x + tx * side, p.y + ty * side, side, side);
        }
      }
      continue;
    }
    // legend の無いステージと、タイルの読み込み前は単色
    ctx.fillStyle = grid.walkable[i] ? COLORS.ground : COLORS.rock;
    ctx.fillRect(p.x, p.y, grid.cell, grid.cell);
  }
}

/** 訪れた村のマスを暗くして、もう用が済んだと分かるようにする */
export function drawVisitedVillages(ctx: CanvasRenderingContext2D, state: BattleState): void {
  const { grid, stage } = state;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  for (const v of stage.villages) {
    if (!state.visited.includes(v.id)) continue;
    const p = mapToLogical({ x: v.col * grid.cell, y: v.row * grid.cell });
    ctx.fillRect(p.x, p.y, grid.cell, grid.cell);
  }
}

// 暗い膜用のオフスクリーン。マップの大きさで1枚を使い回す（毎フレーム作り直さない）
let veil: HTMLCanvasElement | null = null;
const lightCache = new WeakMap<StageDef, LightSource[]>();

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
  lights.forEach((l, i) => {
    const f = flickers[i]!;
    const g = vctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, f.radius);
    g.addColorStop(0, `rgba(0, 0, 0, ${f.alpha})`);
    g.addColorStop(0.5, `rgba(0, 0, 0, ${f.alpha * 0.7})`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    vctx.fillStyle = g;
    vctx.fillRect(l.x - f.radius, l.y - f.radius, f.radius * 2, f.radius * 2);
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
  lights.forEach((l, i) => {
    const f = flickers[i]!;
    const cx = origin.x + l.x;
    const cy = origin.y + l.y;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, f.radius);
    g.addColorStop(0, `rgba(255, 170, 70, ${0.16 * f.alpha})`);
    g.addColorStop(1, 'rgba(255, 170, 70, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - f.radius, cy - f.radius, f.radius * 2, f.radius * 2);
  });
  ctx.restore();
}
