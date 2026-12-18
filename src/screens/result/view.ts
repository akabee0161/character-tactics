import { MAX_PARTY } from '../../core/constants';
import { formatClearTime, hasTimeRank, rankFor, rankForFallen, RANK_COLOR, RANK_LABEL } from '../../core/clear-time';
import { lookupDef } from '../../engine/registry';
import type { Registry } from '../../engine/registry';
import type { ParTimes, StageDef } from '../../engine/schema';
import type { ImageCache } from '../../render/images';
import { victoryHeading } from '../../render/objective-text';
import { FACE_PX, drawFace } from '../../render/sprites';
import { LOGICAL_W } from '../../render/viewport';
import type { ClearRecord, XpGain } from '../../save/progression';
import { BTN, resultSlot } from '../../ui/layout';
import { resultLine } from '../../ui/result-text';
import { FALLBACK_DEF, INK, button, clear } from '../../ui/screens';

export function drawResult(
  ctx: CanvasRenderingContext2D,
  reg: Registry,
  gains: XpGain[],
  clearRec: ClearRecord,
  stage: StageDef,
  images: ImageCache,
): void {
  clear(ctx);
  ctx.fillStyle = INK;
  ctx.font = '28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(victoryHeading(stage.victory), LOGICAL_W / 2, 52);
  // survive は時間が制限時間そのものになるので時間と評価を出さず、倒れた仲間の数で評価する
  if (hasTimeRank(stage.victory)) drawClearTime(ctx, clearRec, stage.parTimes);
  else if (stage.victory.type === 'survive') drawFallenRank(ctx, clearRec);
  ctx.textAlign = 'left';

  ctx.font = '19px sans-serif';
  gains.slice(0, MAX_PARTY).forEach((g, i) => {
    const r = resultSlot(i);
    const def = lookupDef(reg, g.id) ?? { ...FALLBACK_DEF, name: g.id };
    drawFace(ctx, { x: r.x + 20, y: r.y + r.h / 2 }, FACE_PX.small / 2, def, images);
    ctx.fillStyle = INK;
    ctx.font = '19px sans-serif';
    ctx.fillText(def.name, r.x + 44, r.y + 24, r.w - 48);
    ctx.fillStyle = g.joined || g.leveledUp ? '#ffd479' : '#9fb3c4';
    ctx.font = '16px sans-serif';
    // 枠は 240px。長い行は maxWidth で縮めて枠からはみ出さない
    ctx.fillText(resultLine(reg, g), r.x + 44, r.y + 46, r.w - 48 - (g.leveledUp && !g.joined ? 14 : 0));
    if (g.leveledUp && !g.joined) {
      // 押すと札が開く行の印
      ctx.textAlign = 'right';
      ctx.fillText('›', r.x + r.w - 8, r.y + 46);
      ctx.textAlign = 'left';
    }
  });

  button(ctx, BTN.next, '次へ', true, true);
}

/** 結果の画面の見出しの下: 今回の時間と評価、一番速い記録。仲間の行（y=150〜）の上に収める */
function drawClearTime(ctx: CanvasRenderingContext2D, rec: ClearRecord, par: ParTimes): void {
  const cx = LOGICAL_W / 2;
  const rank = rankFor(rec.seconds, par);
  ctx.font = '22px sans-serif';
  const label = 'クリア ';
  const time = formatClearTime(rec.seconds);
  const rankText = rank ? RANK_LABEL[rank] : '';
  const gap = rank ? 14 : 0;
  const w = ctx.measureText(label).width + ctx.measureText(time).width + gap + (rank ? ctx.measureText(rankText).width : 0);
  let x = cx - w / 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.fillText(label + time, x, 88);
  if (rank) {
    x += ctx.measureText(label + time).width + gap;
    ctx.fillStyle = RANK_COLOR[rank];
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(rankText, x, 88);
  }
  ctx.textAlign = 'center';
  ctx.font = '17px sans-serif';
  if (rec.isRecord) {
    ctx.fillStyle = RANK_COLOR.gold;
    ctx.fillText(`最高 ${formatClearTime(rec.best)}　記録更新！`, cx, 118);
  } else {
    ctx.fillStyle = '#9fb3c4';
    ctx.fillText(`最高 ${formatClearTime(rec.best)}`, cx, 118);
  }
}

/** 守り切るステージの結果の画面の見出しの下: 今回の倒れた仲間の数と評価、最少の記録 */
function drawFallenRank(ctx: CanvasRenderingContext2D, rec: ClearRecord): void {
  const cx = LOGICAL_W / 2;
  const rank = rankForFallen(rec.fallen);
  ctx.font = '22px sans-serif';
  const label = `倒れた 仲間 ${rec.fallen}人`;
  const rankText = rank ? RANK_LABEL[rank] : '';
  const gap = rank ? 14 : 0;
  const w = ctx.measureText(label).width + gap + (rank ? ctx.measureText(rankText).width : 0);
  let x = cx - w / 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.fillText(label, x, 88);
  if (rank) {
    x += ctx.measureText(label).width + gap;
    ctx.fillStyle = RANK_COLOR[rank];
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(rankText, x, 88);
  }
  ctx.textAlign = 'center';
  ctx.font = '17px sans-serif';
  const best = rec.bestFallen ?? rec.fallen;
  if (rec.isFallenRecord) {
    ctx.fillStyle = RANK_COLOR.gold;
    ctx.fillText(`最少 ${best}人　記録更新！`, cx, 118);
  } else {
    ctx.fillStyle = '#9fb3c4';
    ctx.fillText(`最少 ${best}人`, cx, 118);
  }
}
