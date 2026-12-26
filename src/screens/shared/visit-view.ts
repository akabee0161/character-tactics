import type { Registry } from '../../engine/registry';
import type { ImageCache } from '../../render/images';
import { drawInline } from '../../render/inline';
import type { InlinePart } from '../../render/inline';
import type { Rect } from '../../core/types';
import { visitUnread } from '../../save/progression';
import type { SaveData } from '../../save/save';
import { visitBox, visitCloseBtn, visitMemberSlot, visitVillageSlot } from './layout';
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

/** 村をたずねる。村が 2 つ以上なら村人を選ぶ段、その後（1 つなら最初から）たずねる仲間を選ぶ段 */
export function drawVisit(ctx: CanvasRenderingContext2D, reg: Registry, save: SaveData, o: VisitOverlay, images: ImageCache): void {
  dimScreen(ctx);
  const env = envOf(reg, images);
  const villages = o.stage.villages;
  const box = visitBox(o.villageId === null);
  roundPanel(ctx, box, '#16202a', INK, 3, 14);
  closeButton(ctx, env, visitCloseBtn(box));

  if (o.villageId === null) {
    drawInline(ctx, env, [{ icon: 'house', size: 34, color: GOLD }], { x: box.x + 24, cy: box.y + 40 });
    villages.forEach((v, i) => {
      const r = visitVillageSlot(i, villages.length);
      roundPanel(ctx, r, '#2c4a63');
      drawInline(ctx, env, [villagerPart(v.npc, 120)], { x: r.x + r.w / 2, cy: r.y + r.h / 2, align: 'center' });
      if (visitUnread(reg, save, o.stage, v.id)) drawUnread(ctx, r);
    });
    return;
  }

  const village = villages.find((v) => v.id === o.villageId);
  drawInline(
    ctx, env, [{ icon: 'house', size: 34, color: GOLD }, villagerPart(village?.npc ?? null, 72)],
    { x: box.x + 24, cy: box.y + 50, gap: 16 },
  );
  o.visitors.forEach((id, i) => {
    const r = visitMemberSlot(i);
    roundPanel(ctx, r, '#2c4a63');
    drawInline(ctx, env, [{ face: id, size: 62 }], { x: r.x + r.w / 2, cy: r.y + 38, align: 'center' });
    drawInline(ctx, env, [{ text: reg.units.get(id)!.name, px: 17, color: INK }], { x: r.x + r.w / 2, cy: r.y + 85, align: 'center', maxW: r.w - 10 });
    if (visitUnread(reg, save, o.stage, o.villageId!, id)) drawUnread(ctx, r);
  });
}
