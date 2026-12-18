import { formatClearTime, hasTimeRank, rankFor, rankForFallen, RANK_COLOR, RANK_LABEL } from '../../core/clear-time';
import { partyIds } from '../../core/party';
import type { Registry } from '../../engine/registry';
import type { ImageCache } from '../../render/images';
import { FACE_PX, drawFace } from '../../render/sprites';
import { isStageUnlocked } from '../../save/progression';
import type { SaveData } from '../../save/save';
import { STAGE_LIST_VIEW, enemyBtnIn, rosterSlot, stageListContentH, stageSlot } from '../../ui/layout';
import { INK, clear, panel } from '../shared/widgets';
import { maxScroll } from '../../ui/scroll';
import { KIND_COLOR, KIND_LABEL } from '../../ui/stat-card';

export function drawStageSelect(
  ctx: CanvasRenderingContext2D,
  reg: Registry,
  save: SaveData,
  images: ImageCache,
  scrollY: number,
): void {
  clear(ctx);
  ctx.fillStyle = INK;
  ctx.font = '30px sans-serif';
  ctx.fillText('どの ステージに 行く？', 40, 100);

  const v = STAGE_LIST_VIEW;
  ctx.save();
  ctx.beginPath();
  ctx.rect(v.x, v.y, v.w, v.h);
  ctx.clip();
  ctx.translate(0, -scrollY);

  reg.stages.forEach((stage, i) => {
    const r = stageSlot(i);
    const unlocked = isStageUnlocked(reg, save, i);
    panel(ctx, r, unlocked ? '#2c4a63' : '#2a2f35');
    ctx.fillStyle = unlocked ? INK : '#78808a';
    ctx.font = '22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(unlocked ? stage.name : 'まだ 行けない', r.x + r.w / 2, unlocked ? r.y + 46 : r.y + 70, r.w - 16);
    if (unlocked) {
      if (save.clearedStageIds.includes(stage.id)) {
        ctx.fillStyle = '#ffd479';
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('クリア済み', r.x + r.w - 10, r.y + 20);
        ctx.textAlign = 'center';
        const best = save.bestTimes[stage.id];
        if (best !== undefined && hasTimeRank(stage.victory)) {
          // 左上に「金 1分58秒」。評価が無い（銅より遅い）ときは時間だけ
          const rank = rankFor(best, stage.parTimes);
          ctx.textAlign = 'left';
          ctx.font = '14px sans-serif';
          let x = r.x + 10;
          if (rank) {
            ctx.fillStyle = RANK_COLOR[rank];
            ctx.fillText(RANK_LABEL[rank], x, r.y + 20);
            x += 22;
          }
          ctx.fillStyle = INK;
          ctx.fillText(formatClearTime(best), x, r.y + 20);
          ctx.textAlign = 'center';
        }
        const bestFallen = save.bestFallen[stage.id];
        if (bestFallen !== undefined && stage.victory.type === 'survive') {
          // 守り切る: 左上に「金 倒れた 0人」。評価が無い（3 人以上）ときは人数だけ。記録が無い古いセーブは何も出さない
          const rank = rankForFallen(bestFallen);
          ctx.textAlign = 'left';
          ctx.font = '14px sans-serif';
          let x = r.x + 10;
          if (rank) {
            ctx.fillStyle = RANK_COLOR[rank];
            ctx.fillText(RANK_LABEL[rank], x, r.y + 20);
            x += 22;
          }
          ctx.fillStyle = INK;
          ctx.fillText(`倒れた ${bestFallen}人`, x, r.y + 20);
          ctx.textAlign = 'center';
        }
      }
      const b = enemyBtnIn(r);
      panel(ctx, b, '#1c3144');
      ctx.fillStyle = INK;
      ctx.font = '18px sans-serif';
      ctx.fillText('敵を 見る', b.x + b.w / 2, b.y + 24);
    }
    ctx.textAlign = 'left';
  });

  ctx.restore();
  drawScrollBar(ctx, reg.stages.length, scrollY);
  drawRoster(ctx, reg, save, images);
}

/**
 * まだ下に続きがあることを見せる。出さないと、画面に収まっている数が
 * 全部だと思われる。収まりきっているときは出さない
 */
function drawScrollBar(ctx: CanvasRenderingContext2D, count: number, scrollY: number): void {
  const v = STAGE_LIST_VIEW;
  const max = maxScroll(stageListContentH(count), v.h);
  if (max <= 0) return;

  const trackX = v.x + v.w - 10;
  const thumbH = Math.max(40, (v.h * v.h) / stageListContentH(count));
  const thumbY = v.y + (v.h - thumbH) * (scrollY / max);
  ctx.fillStyle = 'rgba(242, 239, 228, 0.18)';
  ctx.fillRect(trackX, v.y, 4, v.h);
  ctx.fillStyle = 'rgba(242, 239, 228, 0.55)';
  ctx.fillRect(trackX, thumbY, 4, thumbH);
}

function drawRoster(
  ctx: CanvasRenderingContext2D, reg: Registry, save: SaveData, images: ImageCache,
): void {
  const ids = partyIds(reg, save.members);
  ctx.fillStyle = INK;
  ctx.font = '18px sans-serif';
  ctx.fillText(`仲間 ${ids.length}人（押すと 強さが 見られる）`, 14, rosterSlot(0).y - 10);
  ids.forEach((id, i) => {
    const r = rosterSlot(i);
    panel(ctx, r, '#18222c');
    const def = reg.units.get(id)!;
    drawFace(ctx, { x: r.x + 24, y: r.y + r.h / 2 }, FACE_PX.small / 2, def, images);
    ctx.fillStyle = INK;
    ctx.font = '16px sans-serif';
    // 列が狭いので、はみ出す分は maxWidth で縮める
    ctx.fillText(def.name, r.x + 46, r.y + 22, r.w - 46 - 40);
    ctx.fillStyle = '#9fb3c4';
    ctx.font = '14px sans-serif';
    ctx.fillText(`Lv${save.units[id]!.level}`, r.x + 46, r.y + 42);
    // 攻撃の種類の印（枠で囲んだ小さな文字）
    const kind = KIND_LABEL[def.attack];
    ctx.font = '12px sans-serif';
    const tag = { x: r.x + r.w - 38, y: r.y + 8, w: 30, h: 16 };
    ctx.strokeStyle = KIND_COLOR[def.attack];
    ctx.lineWidth = 1;
    ctx.strokeRect(tag.x + 0.5, tag.y + 0.5, tag.w - 1, tag.h - 1);
    ctx.fillStyle = KIND_COLOR[def.attack];
    ctx.textAlign = 'center';
    ctx.fillText(kind, tag.x + tag.w / 2, tag.y + 12);
    ctx.textAlign = 'left';
  });
}
