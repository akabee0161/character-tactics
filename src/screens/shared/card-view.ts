import { lockedIds, sortieLimit } from '../../core/sortie';
import type { Rect, StatKey } from '../../core/types';
import { lookupDef } from '../../engine/registry';
import type { Registry } from '../../engine/registry';
import type { ChipIcon } from '../../engine/schema/data-files';
import type { IconName } from '../../engine/schema/icon-names';
import { nowMs } from '../../render/clock';
import { drawIcon } from '../../render/icons';
import type { ImageCache } from '../../render/images';
import { chipParts, drawBar, drawInline } from '../../render/inline';
import type { InlinePart } from '../../render/inline';
import { drawRoleBadge } from '../../render/sprites';
import { LOGICAL_H, LOGICAL_W } from '../../render/viewport';
import {
  CARD_CLOSE_BTN, ENEMY_LIST_CLOSE_BTN, SORTIE_DECIDE_BTN, SORTIE_LIST_VIEW, SORTIE_SHEET, STAT_CARD,
  enemyListBox, enemyListRow, sortieScrollMax, sortieSlot, sortieStrengthBtn,
} from './layout';
import { refusalShake } from './overlay';
import type { Overlay, SortieOverlay } from './overlay';
import { drawMoreChevrons, drawScrollBar } from './scroll-hint';
import { REACH_MAX, STAT_ORDER, barRatio, reachCells, statGains, statLabel } from './stat-card';
import type { AttackNote, StatCard, Trait } from './stat-card';
import { GOLD, INK, MUTED, closeButton, envOf, iconButton, roundPanel } from './widgets';

const SHEET = '#16202a';
const ALERT = '#ff5a5a';

function dim(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = 'rgba(8, 12, 16, 0.72)';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
}

const STAT_COLOR: Record<StatKey, string> = {
  maxHp: '#ff7b7b', power: '#ffb869', guard: '#8fc3f0', resist: '#c8a2ff', speed: '#8fe0a0',
};

/** 能力の絵。攻撃（power）は、魔法なら火、回復ならハート */
function statIcon(key: StatKey, attack: StatCard['attack']): IconName {
  switch (key) {
    case 'maxHp': return 'heart';
    case 'power': return attack === 'magic' ? 'fire' : attack === 'heal' ? 'heart' : 'sword';
    case 'guard': return 'shield';
    case 'resist': return 'ward';
    case 'speed': return 'boot';
  }
}

/** 攻撃 → 何で減るか（heal は ハート → 人） */
const NOTE_ICONS: Record<AttackNote, readonly [ChipIcon, ChipIcon]> = {
  guard: ['sword', 'shield'], resist: ['fire', 'ward'], pierce: ['sword', 'brokenShield'], heal: ['heart', 'person'],
};

const ARROW: InlinePart = { icon: 'arrow', size: 20, color: MUTED };

function traitParts(t: Trait): InlinePart[] {
  // 盾は「矢 → 盾 → ダメージは cap まで」
  return t.type === 'flying'
    ? chipParts('wing', '', 30)
    : [...chipParts('role:bow'), ARROW, ...chipParts('shield'), ...chipParts('sword', `${t.cap}`)];
}

/**
 * 強さのカード。card.before があれば上がった能力を金色にして「前 ▲ 後」で書く。
 * closeBtn が CARD_CLOSE_BTN なら右上の ×、それ以外（レベルアップ）は ▶ で、技と届く距離の代わりにセリフを出す
 */
export function drawStatCard(
  ctx: CanvasRenderingContext2D, reg: Registry, card: StatCard, images: ImageCache, closeBtn: Rect,
): void {
  dim(ctx);
  const env = envOf(reg, images);
  const c = STAT_CARD;
  roundPanel(ctx, c, SHEET, INK, 3, 14);
  const left = c.x + 24;
  const right = c.x + c.w - 24;
  const width = c.w - 48;

  drawInline(ctx, env, [{ face: card.defId, size: 84 }], { x: left, cy: c.y + 98 });
  ctx.fillStyle = INK;
  ctx.font = '32px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(card.name, left + 100, c.y + 88, 270);
  const def = lookupDef(reg, card.defId);
  if (def) drawRoleBadge(ctx, { x: left + 100, y: c.y + 106, w: 32, h: 32 }, def, images);

  if (card.before) {
    drawInline(ctx, env, [
      { text: `Lv${card.before.level}`, px: 22, color: MUTED },
      { icon: 'up', size: 36, color: GOLD },
      { text: `Lv${card.level}`, px: 34, color: GOLD, bold: true },
    ], { x: right, cy: c.y + 122, align: 'right' });
  } else {
    const parts: InlinePart[] = [];
    if (card.level !== null) parts.push({ text: `Lv${card.level}`, px: 28, color: GOLD });
    if (card.count !== null) parts.push({ icon: 'skull', size: 24, color: MUTED }, { text: `×${card.count}`, px: 22, color: INK });
    drawInline(ctx, env, parts, { x: right, cy: c.y + 122, align: 'right' });
  }

  const showSkill = closeBtn === CARD_CLOSE_BTN;
  const rowY = c.y + 186;
  if (card.line !== null) {
    // レベルアップのセリフ。改行は取って 1 行で出す
    drawInline(ctx, env, [{ text: `「${card.line.replace(/\n/g, '')}」`, px: 23, color: INK }], { x: left, cy: rowY, maxW: width });
  } else {
    drawReach(ctx, left, rowY, reachCells(card.range));
    const [from, to] = NOTE_ICONS[card.note];
    drawInline(ctx, env, [...chipParts(from, '', 28), ARROW, ...chipParts(to, '', 28)], { x: right, cy: rowY, align: 'right' });
  }

  const gained = new Set(card.before ? statGains(card.before.stats, card.stats).map((g) => g.key) : []);
  STAT_ORDER.forEach((key, i) => {
    const cy = c.y + 246 + i * 46;
    const up = gained.has(key);
    drawInline(ctx, env, [{ icon: statIcon(key, card.attack), size: 32, color: STAT_COLOR[key] }], { x: left, cy });
    drawInline(ctx, env, [{ text: statLabel(key, card.attack), px: 18, color: MUTED }], { x: left + 42, cy, maxW: 78 });
    drawBar(ctx, { x: left + 126, y: cy - 8, w: 170, h: 16 }, barRatio(key, card.stats[key]), STAT_COLOR[key]);
    const now: InlinePart = { text: `${card.stats[key]}`, px: 24, color: up ? GOLD : INK };
    drawInline(
      ctx, env,
      card.before && up ? [{ text: `${card.before.stats[key]}`, px: 24, color: GOLD }, { icon: 'up', size: 22, color: GOLD }, now] : [now],
      { x: right, cy, align: 'right', gap: 4 },
    );
  });

  if (showSkill) {
    closeButton(ctx, env, CARD_CLOSE_BTN);
    let y = c.y + 482;
    if (card.skill) {
      ctx.fillStyle = '#1f2c38';
      ctx.beginPath();
      ctx.roundRect(left, y, width, 92, 10);
      ctx.fill();
      drawInline(ctx, env, [{ icon: 'star', size: 24, color: GOLD }, { text: card.skill.label, px: 23, color: INK }], { x: left + 14, cy: y + 26 });
      const chips = card.skill.chips.map((chip) => chipParts(chip.icon, chip.text));
      drawInline(ctx, env, chips.flat(), { x: left + 14, cy: y + 66, maxW: width - 28 });
      y += 104;
    }
    drawInline(ctx, env, card.traits.flatMap(traitParts), { x: left + 14, cy: y + 20, maxW: width - 28 });
  } else {
    iconButton(ctx, env, closeBtn, [{ icon: 'play', size: 38 }], 'main');
  }
}

/** 届く距離。的の絵と、届くマスの数だけ光る棒 */
function drawReach(ctx: CanvasRenderingContext2D, x: number, cy: number, cells: number): void {
  drawIcon(ctx, 'target', x, cy - 14, 28, MUTED);
  for (let i = 0; i < REACH_MAX; i++) {
    ctx.fillStyle = i < cells ? GOLD : '#2a3642';
    ctx.fillRect(x + 38 + i * 30, cy - 13, 26, 26);
  }
}

/** ステージに出る敵の一覧。行を押すとその敵のカードが開く */
export function drawEnemyList(
  ctx: CanvasRenderingContext2D, reg: Registry, o: Extract<Overlay, { kind: 'enemies' }>, images: ImageCache,
): void {
  dim(ctx);
  const env = envOf(reg, images);
  const box = enemyListBox(o.enemies.length);
  roundPanel(ctx, box, SHEET, INK, 3, 14);
  drawInline(ctx, env, [{ icon: 'skull', size: 32, color: '#ff9a7a' }, { text: o.title, px: 26, color: INK }], { x: box.x + 24, cy: box.y + 40, maxW: 370 });
  closeButton(ctx, env, ENEMY_LIST_CLOSE_BTN);
  o.enemies.forEach((e, i) => {
    const r = enemyListRow(i);
    const cy = r.y + r.h / 2;
    roundPanel(ctx, r, '#18222c', '#5a6673');
    drawInline(ctx, env, [{ face: e.defId, size: 50 }, { text: e.name, px: 24, color: INK }], { x: r.x + 14, cy, gap: 14, maxW: 290 });
    drawInline(ctx, env, [{ text: `×${e.count}`, px: 24, color: GOLD }, { icon: 'lens', size: 28, color: MUTED }], { x: r.x + r.w - 16, cy, gap: 14, align: 'right' });
  });
}

/**
 * 出撃の一覧。上は上限の数の丸（出る人数ぶん光る）、候補の枠（3 列）、下に「✓」。
 * 出る人は金色の枠とチェック、外せない人は錠、出ない人は暗い。右下の虫めがねでカードが開く。
 * 断ったときは文を出さず、上限なら丸が、外せない人ならその枠が、赤くなってゆれる
 */
export function drawSortieList(
  ctx: CanvasRenderingContext2D, reg: Registry, o: SortieOverlay, levelOf: (id: string) => number, images: ImageCache,
): void {
  dim(ctx);
  const env = envOf(reg, images);
  roundPanel(ctx, SORTIE_SHEET, SHEET, INK, 3, 14);
  const shake = o.refusal === null ? 0 : refusalShake(o.refusal, nowMs());

  const full = o.refusal?.reason === 'full';
  const cy = SORTIE_SHEET.y + 36;
  drawIcon(ctx, 'people', SORTIE_SHEET.x + 20, cy - 17, 34, INK);
  ctx.strokeStyle = full ? ALERT : GOLD;
  ctx.fillStyle = full ? ALERT : GOLD;
  ctx.lineWidth = 3;
  for (let i = 0; i < sortieLimit(o.stage); i++) {
    ctx.beginPath();
    ctx.arc(SORTIE_SHEET.x + 82 + i * 34 + (full ? shake : 0), cy, 12, 0, Math.PI * 2);
    if (i < o.chosen.length) ctx.fill();
    ctx.stroke();
  }

  const locked = lockedIds(o.stage);
  // 16 人目からは枠の並びだけを縦に送る。見える範囲の外にはみ出す分は切る
  ctx.save();
  ctx.beginPath();
  ctx.rect(SORTIE_LIST_VIEW.x, SORTIE_LIST_VIEW.y, SORTIE_LIST_VIEW.w, SORTIE_LIST_VIEW.h);
  ctx.clip();
  o.candidates.forEach((id, i) => {
    const slot = sortieSlot(i, o.scrollY);
    const refused = o.refusal?.reason === 'locked' && o.refusal.id === id;
    const r = refused ? { ...slot, x: slot.x + shake } : slot;
    const on = o.chosen.includes(id);
    ctx.save();
    if (!on) ctx.globalAlpha = 0.6;
    roundPanel(ctx, r, on ? '#3a3620' : '#18222c', refused ? ALERT : on ? GOLD : '#5a6673', on ? 3 : 2);
    drawInline(ctx, env, [{ face: id, size: 40 }], { x: r.x + 10, cy: r.y + 30 });
    const def = lookupDef(reg, id);
    drawInline(ctx, env, [{ text: def?.name ?? id, px: 17, color: INK }], { x: r.x + 58, cy: r.y + 20, maxW: r.w - 66 });
    drawInline(ctx, env, [{ text: `Lv${levelOf(id)}`, px: 15, color: MUTED }], { x: r.x + 58, cy: r.y + 41 });
    if (def) drawRoleBadge(ctx, { x: r.x + 14, y: r.y + 53, w: 28, h: 28 }, def, images);
    if (on) drawIcon(ctx, locked.includes(id) ? 'lock' : 'check', r.x + 58, r.y + 55, 26, refused ? ALERT : GOLD);
    ctx.restore();
    iconButton(ctx, env, sortieStrengthBtn(r), [{ icon: 'lens', size: 22 }]);
  });
  ctx.restore();
  const max = sortieScrollMax(o.candidates.length);
  drawScrollBar(ctx, SORTIE_LIST_VIEW, max + SORTIE_LIST_VIEW.h, o.scrollY);
  drawMoreChevrons(ctx, SORTIE_LIST_VIEW, max, o.scrollY);
  iconButton(ctx, env, SORTIE_DECIDE_BTN, [{ icon: 'check', size: 44 }], o.chosen.length > 0 ? 'main' : 'off');
}
