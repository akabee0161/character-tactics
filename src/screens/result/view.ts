import { MAX_PARTY } from '../../core/constants';
import { formatClearTime, hasTimeRank, rankFor, rankForFallen, RANK_COLOR } from '../../core/clear-time';
import { defOrFallback } from '../../render/def-fallback';
import type { Registry } from '../../engine/registry';
import type { IconName } from '../../engine/schema/icon-names';
import type { StageDef } from '../../engine/schema/stage';
import { bob, drawIcon } from '../../render/icons';
import type { ImageCache } from '../../render/images';
import { drawBar, drawInline } from '../../render/inline';
import type { InlineEnv, InlinePart } from '../../render/inline';
import { LOGICAL_W } from '../../render/viewport';
import type { ClearRecord, XpGain } from '../../save/progression';
import { resultSlot, NEXT_BTN } from './layout';
import { resultRow } from './result-row';
import { GOLD, INK, MUTED, clear, envOf, iconButton } from '../shared/widgets';

/** 勝ち。上から、大きなメダル、今回の記録、一番良い記録、仲間の行、次へ（▶） */
export function drawResult(
  ctx: CanvasRenderingContext2D,
  reg: Registry,
  gains: XpGain[],
  clearRec: ClearRecord,
  stage: StageDef,
  images: ImageCache,
): void {
  clear(ctx);
  const env = envOf(reg, images);
  drawRecord(ctx, env, clearRec, stage);
  gains.slice(0, MAX_PARTY).forEach((g, i) => drawGain(ctx, env, g, i));
  iconButton(ctx, env, NEXT_BTN, [{ icon: 'play', size: 42 }], 'main');
}

/** 今回の記録と一番良い記録。守り切るステージは時間が誰でも同じなので、倒れた人数で評価する */
function drawRecord(ctx: CanvasRenderingContext2D, env: InlineEnv, rec: ClearRecord, stage: StageDef): void {
  const timed = hasTimeRank(stage.victory);
  const rank = timed ? rankFor(rec.seconds, stage.parTimes) : rankForFallen(rec.fallen);
  const cx = LOGICAL_W / 2;
  // 評価が無い（銅に届かない）ときは、メダルの代わりにチェック
  drawIcon(ctx, rank === null ? 'check' : 'medal', cx - 75, 24, 150, rank === null ? MUTED : RANK_COLOR[rank]);

  const icon: IconName = timed ? 'clock' : 'person';
  const now = timed ? formatClearTime(rec.seconds) : `${rec.fallen}`;
  const best = timed ? formatClearTime(rec.best) : `${rec.bestFallen ?? rec.fallen}`;
  const isNew = timed ? rec.isRecord : rec.isFallenRecord;
  drawInline(ctx, env, [{ icon, size: 34, color: INK }, { text: now, px: 36, color: INK }], { x: cx, cy: 208, align: 'center' });

  const color = isNew ? GOLD : MUTED;
  const parts: InlinePart[] = [{ icon: 'crown', size: 26, color }, { text: best, px: 24, color }];
  if (isNew) parts.push({ text: 'NEW', px: 20, color: GOLD, bold: true });
  drawInline(ctx, env, parts, { x: cx, cy: 256, align: 'center' });
}

/** 仲間の行。顔・名前・レベルと経験値の棒。加わった人は「人に＋」、上がった人は ▲ と虫めがね（押すとカード） */
function drawGain(ctx: CanvasRenderingContext2D, env: InlineEnv, g: XpGain, index: number): void {
  const r = resultSlot(index);
  const x = r.x + 76;
  drawInline(ctx, env, [{ face: g.id, size: 64 }], { x: r.x + 2, cy: r.y + r.h / 2 });
  drawInline(ctx, env, [{ text: defOrFallback(env.reg, g.id).name, px: 20, color: INK }], { x, cy: r.y + 24, maxW: r.w - 110 });
  const row = resultRow(env.reg, g);
  if (row.type === 'joined') {
    drawIcon(ctx, 'join', x, r.y + 42, 32, GOLD);
    return;
  }
  const lv: InlinePart[] = [{ text: `Lv${row.level}`, px: 20, color: row.up ? GOLD : MUTED }];
  drawInline(ctx, env, lv, { x, cy: r.y + 56 });
  if (row.up) {
    drawIcon(ctx, 'up', x + 50, r.y + 42 + bob(4), 22, GOLD);
    drawIcon(ctx, 'lens', r.x + r.w - 26, r.y + 14, 22, MUTED);
  }
  drawBar(ctx, { x: x + 82, y: r.y + 50, w: 76, h: 12 }, row.xpRatio, GOLD);
}
