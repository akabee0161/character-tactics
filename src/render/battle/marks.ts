import { lookupSpeaker } from '../../engine/registry';
import type { Registry } from '../../engine/registry';
import { CELL_PX } from '../../engine/schema/base';
import type { VillageDef } from '../../engine/schema/stage-events';
import type { StageDef } from '../../engine/schema/stage';
import type { BattleState } from '../../core/types';
import { defOrFallback } from '../def-fallback';
import { alertMarks } from '../objectives-view';
import { bodyCenter, drawFace, drawHalf, faceImageFor } from '../sprites';
import { drawGrayFace } from '../gray-face';
import type { ImageCache } from '../images';
import { terrainAt } from '../terrain/field';
import { LOGICAL_W, mapToLogical } from '../viewport';
import { COLORS } from './palette';
import { UNIT_R } from './units';

/** 説得できる敵の頭上の右寄り（絵の上端の 4px 上）に、黄色の吹き出し（12x10px、黒い点 3 つ）を出す */
export function drawPersuasionMarks(ctx: CanvasRenderingContext2D, reg: Registry, state: BattleState): void {
  for (const u of state.units) {
    if (u.side !== 'enemy' || u.persuasion === null || u.retired || u.hp <= 0) continue;
    const def = defOrFallback(reg, u.defId);
    const p = bodyCenter(mapToLogical(u.pos), def, UNIT_R);
    const half = drawHalf(def, UNIT_R);
    // HPバー（幅 26）と「！」（中央）に重ならないよう、HPバーの右隣に置く
    // 画面の右端でクリップしないよう、吹き出し（幅 12）が収まる位置までに抑える
    const x = Math.min(Math.round(p.x + 15), LOGICAL_W - 12);
    const y = Math.round(p.y - half - 4 - 10);
    ctx.fillStyle = '#ffd479';
    ctx.fillRect(x, y, 12, 8);
    ctx.fillRect(x + 2, y + 8, 3, 2); // 吹き出しの尾
    ctx.fillStyle = '#000';
    for (const dx of [2, 5, 8]) ctx.fillRect(x + dx, y + 3, 2, 2);
  }
}

const VILLAGER_PX = 32;

/** 家の絵が出ない村（塔の壁・テントなどに置いた村） */
export function unhousedVillages(stage: StageDef): VillageDef[] {
  return stage.villages.filter((v) => {
    const t = terrainAt(stage, v.col, v.row);
    return t !== 'village' && t !== 'village-gravel';
  });
}

/** 家の絵が出ない村のマスに、村人の丸い顔を出す。訪れた後は灰色にする */
export function drawVillagerMarks(ctx: CanvasRenderingContext2D, reg: Registry, state: BattleState, images: ImageCache): void {
  for (const v of unhousedVillages(state.stage)) {
    const def = v.npc === null ? null : lookupSpeaker(reg, v.npc);
    if (!def) continue;
    const p = mapToLogical({ x: (v.col + 0.5) * CELL_PX, y: (v.row + 0.5) * CELL_PX });
    const r = VILLAGER_PX / 2;
    const visited = state.visited.includes(v.id);
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#16202a';
    ctx.fill();
    ctx.strokeStyle = visited ? '#5f6b76' : COLORS.goal;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.clip();
    if (visited) drawGrayFace(ctx, images, faceImageFor(def.sprites, VILLAGER_PX), p.x - r, p.y - r, VILLAGER_PX);
    else drawFace(ctx, p, r, def, images);
    ctx.restore();
  }
}

/** 気づかれた敵の頭上に「！」を出す。索敵範囲そのものは見せない */
export function drawAlertMarks(ctx: CanvasRenderingContext2D, reg: Registry, state: BattleState): void {
  ctx.fillStyle = COLORS.alert;
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  for (const m of alertMarks(state.units, state.time)) {
    const def = defOrFallback(reg, m.defId);
    const p = bodyCenter(mapToLogical(m.pos), def, UNIT_R);
    const half = drawHalf(def, UNIT_R);
    ctx.fillText('！', p.x, p.y - half - 10);
  }
  ctx.textAlign = 'left';
}

export function drawVictoryMarker(ctx: CanvasRenderingContext2D, stage: StageDef): void {
  // ゴールがあるのは reach だけ（survive・annihilate は上の帯に条件を出す。工程 1 の Task 7）
  if (stage.victory.type !== 'reach') return;
  const p = mapToLogical(stage.victory.pos);
  ctx.strokeStyle = COLORS.goal;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(p.x, p.y, stage.victory.radius, 0, Math.PI * 2);
  ctx.stroke();

  // 旗。ここがゴールだとひと目でわかるように
  ctx.fillStyle = COLORS.goal;
  ctx.fillRect(p.x - 2, p.y - 26, 4, 26);
  ctx.beginPath();
  ctx.moveTo(p.x + 2, p.y - 26);
  ctx.lineTo(p.x + 22, p.y - 19);
  ctx.lineTo(p.x + 2, p.y - 12);
  ctx.closePath();
  ctx.fill();
}

/** 護衛対象の頭上に印を出す。倒れたら即敗北するのがどれかを盤面で示す */
export function drawEscortMarks(ctx: CanvasRenderingContext2D, state: BattleState, escorts: Set<string>): void {
  ctx.fillStyle = COLORS.escort;
  for (const u of state.units) {
    if (u.retired || u.side !== 'player' || !escorts.has(u.defId)) continue;
    const def = defOrFallback(state.reg, u.defId);
    const p = bodyCenter(mapToLogical(u.pos), def, UNIT_R);
    const half = drawHalf(def, UNIT_R);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - half - 14);
    ctx.lineTo(p.x - 6, p.y - half - 24);
    ctx.lineTo(p.x + 6, p.y - half - 24);
    ctx.closePath();
    ctx.fill();
  }
}

/** 出撃している全員ぶんの移動先を常に出す。誰がどこへ向かっているかを盤面だけで読めるようにする */
export function drawGoalMarkers(
  ctx: CanvasRenderingContext2D,
  reg: Registry,
  state: BattleState,
  selected: string | null,
): void {
  for (const unit of state.units) {
    if (unit.side !== 'player' || unit.retired || !unit.goalPos) continue;
    const a = mapToLogical(unit.pos);
    const g = mapToLogical(unit.goalPos);
    const color = defOrFallback(reg, unit.defId).color;
    const isSelected = unit.uid === selected;

    ctx.strokeStyle = color;

    if (isSelected) {
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(g.x, g.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.lineWidth = isSelected ? 3 : 2;
    ctx.beginPath();
    ctx.arc(g.x, g.y, isSelected ? 11 : 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(g.x, g.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}
