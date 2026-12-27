import type { Registry } from '../../engine/registry';
import type { ImageCache } from '../../render/images';
import { drawInline } from '../../render/inline';
import type { InlinePart } from '../../render/inline';
import type { Rect } from '../../core/types';
import { visitUnread } from '../../save/progression';
import type { SaveData } from '../../save/save';
import { VISIT_BOX, visitCloseBtn, visitVillageSlot } from './layout';
import type { VisitOverlay } from './overlay';
import { GOLD, INK, closeButton, dimScreen, envOf, roundPanel } from './widgets';

/** 未読の印。枠の右上に金色の「！」 */
export function drawUnread(ctx: CanvasRenderingContext2D, r: Rect): void {
  ctx.save();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(r.x + r.w - 4, r.y + 4, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a1a1a';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('！', r.x + r.w - 4, r.y + 5);
  ctx.restore();
}

/** 村人の顔（npc の無い村は家の絵） */
function villagerPart(npc: string | null, size: number): InlinePart {
  return npc === null ? { icon: 'house', size, color: GOLD } : { face: npc, size };
}

/** 村をたずねる。村が 2 つ以上あるステージで、村人を選ぶ */
export function drawVisit(ctx: CanvasRenderingContext2D, reg: Registry, save: SaveData, o: VisitOverlay, images: ImageCache): void {
  dimScreen(ctx);
  const env = envOf(reg, images);
  const villages = o.stage.villages;
  roundPanel(ctx, VISIT_BOX, '#16202a', INK, 3, 14);
  closeButton(ctx, env, visitCloseBtn(VISIT_BOX));
  drawInline(ctx, env, [{ icon: 'house', size: 34, color: GOLD }], { x: VISIT_BOX.x + 24, cy: VISIT_BOX.y + 40 });
  villages.forEach((v, i) => {
    const r = visitVillageSlot(i, villages.length);
    roundPanel(ctx, r, '#2c4a63');
    drawInline(ctx, env, [villagerPart(v.npc, 120)], { x: r.x + r.w / 2, cy: r.y + r.h / 2, align: 'center' });
    if (visitUnread(reg, save, o.stage, v.id)) drawUnread(ctx, r);
  });
}
