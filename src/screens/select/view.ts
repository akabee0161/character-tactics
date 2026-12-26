import { formatClearTime, hasTimeRank, rankFor, rankForFallen, RANK_COLOR } from '../../core/clear-time';
import type { Rank } from '../../core/clear-time';
import { partyIds } from '../../core/party';
import { GARUM_ITEMS, TRUTH_STAGE } from '../../core/story';
import type { Rect } from '../../core/types';
import type { Registry } from '../../engine/registry';
import type { StageDef } from '../../engine/schema/stage';
import { bob, drawIcon } from '../../render/icons';
import type { ImageCache } from '../../render/images';
import { drawInline } from '../../render/inline';
import type { InlineEnv, InlinePart } from '../../render/inline';
import { itemIcon } from '../../render/item-icon';
import { GOAL_ICON } from '../../render/objective';
import { drawRoleBadge } from '../../render/sprites';
import { canVisit, isStageUnlocked, shouldReturnToTruth, showsKeyItems, storyPhase, visibleStageCount, visitUnread } from '../../save/progression';
import type { SaveData } from '../../save/save';
import { ROSTER_VIEW, SOUND_BTN, STAGE_LIST_VIEW, enemyBtnIn, itemSlot, rosterScrollMax, rosterSlot, stageListContentH, stageSlot, visitBtnIn } from './layout';
import { drawMoreChevrons, drawScrollBar } from '../shared/scroll-hint';
import { GOLD, INK, MUTED, clear, envOf, roundPanel, soundButton } from '../shared/widgets';
import { drawUnread } from '../shared/visit-view';
import { stageEnemies } from '../shared/stat-card';

/** 枠に出す敵の顔の数。残りは押して一覧で見る */
const FACES_MAX = 4;
/** 村をたずねるボタンがある枠の、敵の顔の数 */
const FACES_MAX_WITH_VISIT = 3;

export function drawStageSelect(
  ctx: CanvasRenderingContext2D,
  reg: Registry,
  save: SaveData,
  images: ImageCache,
  scrollY: number,
  rosterScroll: number,
  soundOn: boolean,
): void {
  clear(ctx);
  const env = envOf(reg, images);
  drawIcon(ctx, 'map', 20, 48, 44, GOLD);
  soundButton(ctx, env, SOUND_BTN, soundOn);

  if (showsKeyItems(save)) drawKeyItems(ctx, env, save);

  const v = STAGE_LIST_VIEW;
  ctx.save();
  ctx.beginPath();
  ctx.rect(v.x, v.y, v.w, v.h);
  ctx.clip();
  ctx.translate(0, -scrollY);
  const count = visibleStageCount(reg, save);
  reg.stages.slice(0, count).forEach((stage, i) => {
    const r = stageSlot(i);
    if (isStageUnlocked(reg, save, i)) drawStageSlot(ctx, env, save, stage, r);
    else {
      roundPanel(ctx, r, '#1b232b', '#39444e');
      drawIcon(ctx, 'lock', r.x + r.w / 2 - 22, r.y + r.h / 2 - 22, 44, '#5f6b76');
    }
  });
  ctx.restore();
  drawScrollBar(ctx, STAGE_LIST_VIEW, stageListContentH(count), scrollY);
  drawRoster(ctx, reg, save, images, rosterScroll);
}

/** 「だいじなもの」の 3 つの枠。まだの物は「？」。押すと仲間の話が読める枠（足りない物の手がかり、そろった後は 3 つとも）は、縁を金色にする */
function drawKeyItems(ctx: CanvasRenderingContext2D, env: InlineEnv, save: SaveData): void {
  const hinted = storyPhase(save) === 'falseEnd';
  GARUM_ITEMS.forEach((id, i) => {
    const r = itemSlot(i);
    const has = save.items.includes(id);
    const talks = hinted && (!has || shouldReturnToTruth(save));
    roundPanel(ctx, r, has ? '#4a3a18' : '#18222c', talks ? GOLD : '#5a6673', talks ? 3 : 2);
    if (has) drawIcon(ctx, itemIcon(id), r.x + 12, r.y + 12, 36, GOLD);
    else drawInline(ctx, env, [{ text: '？', px: 32, color: hinted ? GOLD : MUTED, bold: true }], { x: r.x + r.w / 2, cy: r.y + r.h / 2, align: 'center' });
  });
}

/** 行けるステージの枠。上から、勝ちの条件の絵と名前、メダルと記録（まだなら動く ▼）、出る敵の顔 */
function drawStageSlot(ctx: CanvasRenderingContext2D, env: InlineEnv, save: SaveData, stage: StageDef, r: Rect): void {
  const cleared = save.clearedStageIds.includes(stage.id);
  // クリア済みでも、もう一度行くと続きが開く 10 は、次に行く枠と同じ見た目にする
  const next = !cleared || (stage.id === TRUTH_STAGE && shouldReturnToTruth(save));
  roundPanel(ctx, r, '#2c4a63', next ? GOLD : INK, next ? 4 : 2);
  drawInline(
    ctx, env, [{ icon: GOAL_ICON[stage.victory.type], size: 24, color: GOLD }, { text: stage.name, px: 21, color: INK }],
    { x: r.x + 12, cy: r.y + 24, maxW: r.w - 24 },
  );
  if (cleared) drawInline(ctx, env, recordParts(save, stage), { x: r.x + 12, cy: r.y + 56 });
  if (next) drawIcon(ctx, 'down', cleared ? r.x + r.w - 38 : r.x + 12, r.y + 40 + bob(), 26, GOLD);

  const withVisit = canVisit(save, stage);
  const b = enemyBtnIn(r, withVisit);
  roundPanel(ctx, b, '#1c3144', '#4f6b82', 1, 8);
  const faces = stageEnemies(env.reg, stage).slice(0, withVisit ? FACES_MAX_WITH_VISIT : FACES_MAX);
  drawInline(ctx, env, faces.map((e) => ({ face: e.defId, size: 32, ring: '#e06a5a' })), { x: b.x + 6, cy: b.y + b.h / 2, gap: 7 });
  drawIcon(ctx, 'lens', b.x + b.w - 30, b.y + b.h / 2 - 12, 24, INK);
  if (!withVisit) return;
  const h = visitBtnIn(r);
  roundPanel(ctx, h, '#1c3144', '#4f6b82', 1, 8);
  drawIcon(ctx, 'house', h.x + h.w / 2 - 14, h.y + h.h / 2 - 14, 28, GOLD);
  if (stage.villages.some((v) => visitUnread(env.reg, save, stage, v.id))) drawUnread(ctx, h);
}

/** クリア済みの枠の記録。メダル（評価が無ければチェック）と、時間か、守り切るなら倒れた人数 */
function recordParts(save: SaveData, stage: StageDef): InlinePart[] {
  const mark = (rank: Rank | null): InlinePart =>
    rank === null ? { icon: 'check', size: 26, color: MUTED } : { icon: 'medal', size: 28, color: RANK_COLOR[rank] };
  if (hasTimeRank(stage.victory)) {
    const best = save.bestTimes[stage.id];
    if (best === undefined) return [mark(null)];
    return [mark(rankFor(best, stage.parTimes)), { icon: 'clock', size: 20, color: MUTED }, { text: formatClearTime(best), px: 18, color: INK }];
  }
  const fallen = save.bestFallen[stage.id];
  // 記録が無い古いセーブは、クリアの印だけ
  if (fallen === undefined) return [mark(null)];
  return [mark(rankForFallen(fallen)), { icon: 'person', size: 20, color: MUTED }, { text: `${fallen}`, px: 18, color: INK }];
}

function drawRoster(
  ctx: CanvasRenderingContext2D, reg: Registry, save: SaveData, images: ImageCache, scrollY: number,
): void {
  const env = envOf(reg, images);
  const ids = partyIds(reg, save.members);
  drawInline(ctx, env, [{ icon: 'people', size: 26, color: MUTED }, { text: `${ids.length}`, px: 20, color: MUTED }], { x: 14, cy: ROSTER_VIEW.y - 16 });
  // 16 人目からは縦に送る。見える範囲の外にはみ出す分は切る
  ctx.save();
  ctx.beginPath();
  ctx.rect(ROSTER_VIEW.x, ROSTER_VIEW.y, ROSTER_VIEW.w, ROSTER_VIEW.h);
  ctx.clip();
  ids.forEach((id, i) => {
    const r = rosterSlot(i, scrollY);
    const def = reg.units.get(id)!;
    roundPanel(ctx, r, '#18222c', '#5a6673');
    drawInline(ctx, env, [{ face: id, size: 38 }], { x: r.x + 7, cy: r.y + r.h / 2 });
    drawInline(ctx, env, [{ text: def.name, px: 17, color: INK }], { x: r.x + 53, cy: r.y + 16, maxW: r.w - 53 - 36 });
    drawInline(ctx, env, [{ text: `Lv${save.units[id]!.level}`, px: 15, color: MUTED }], { x: r.x + 53, cy: r.y + 36 });
    drawRoleBadge(ctx, { x: r.x + r.w - 34, y: r.y + 12, w: 26, h: 26 }, def, images);
  });
  ctx.restore();
  const max = rosterScrollMax(ids.length);
  drawScrollBar(ctx, ROSTER_VIEW, max + ROSTER_VIEW.h, scrollY);
  drawMoreChevrons(ctx, ROSTER_VIEW, max, scrollY);
}
