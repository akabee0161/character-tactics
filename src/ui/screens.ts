import { lookupDef, lookupSpeaker, skillParam } from '../engine/registry';
import { MAX_PARTY } from '../core/constants';
import { partyIds } from '../core/party';
import { DEFAULT_SKILL_COOLDOWN } from '../core/skills';
import type { ImageCache } from '../render/images';
import { FACE_PX, drawFace, drawRoleBadge } from '../render/sprites';
import { BUFF_COLOR, activeBuffs, drawUpTriangle } from '../render/buff-marks';
import { readyGlowAlpha } from '../render/effects';
import { LOGICAL_H, LOGICAL_W, mapToLogical } from '../render/viewport';
import {
  BOTTOM_PANEL_Y, BTN, CONDITION_CARD_H, CONDITION_CARD_W, CONDITION_CARD_X, MESSAGE_BAR, SORTIE_BTN, SPEECH_BODY_X, SPEECH_FONT_PX, SPEECH_LINE_H,
  SPEECH_MAX_LINES, STAGE_LIST_VIEW, START_BTN, TALK_BODY_X, TALK_FONT, TALK_LINE_H, TALK_PAD, TALK_WINDOW,
  conditionCardY, enemyBtnIn, hpBarIn, portraitSlot, resultSlot, roleBadgeIn, rosterSlot, speechLines, stageListContentH, stageSlot,
} from './layout';
import { currentSpeaker, pageCount, visibleLines } from './talk';
import { isStageUnlocked } from '../save/progression';
import { formatClearTime, hasTimeRank, rankFor, rankForFallen, RANK_COLOR, RANK_LABEL } from '../core/clear-time';
import { maxScroll } from './scroll';
import { resultLine } from './result-text';
import { victoryHeading, victoryLabel } from '../render/objective-text';
import { KIND_COLOR, KIND_LABEL } from './stat-card';
import type { Speech } from './speech';
import type { TalkState } from './talk';
import type { FallenBanner } from './fallen';
import type { ClearRecord, XpGain } from '../save/progression';
import type { Registry } from '../engine/registry';
import type { ParTimes, StageDef, ValidationError } from '../engine/schema';
import type { SaveData } from '../save/save';
import type { BattleState } from '../core/types';
import type { Rect } from '../core/types';

export const INK = '#f2efe4';
const PANEL = 'rgba(16, 24, 32, 0.88)';
export const FALLBACK_DEF = { name: '', color: '#888888', role: '', sprites: { role: null, face: null, faceSmall: null, map: null } };

export function panel(ctx: CanvasRenderingContext2D, r: Rect, fill = PANEL): void {
  ctx.fillStyle = fill;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
}

/**
 * primary は主要な導線のボタン。有効な暗い紺（#2c4a63）と無効な暗い灰（#2a2f35）は
 * 並べないと区別がつかず、「押せないボタン」に見えてしまうため、押してほしいボタンは
 * アクセント色で塗る
 */
export function button(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  label: string,
  enabled = true,
  primary = false,
): void {
  const fill = !enabled ? '#2a2f35' : primary ? '#ffd479' : '#2c4a63';
  panel(ctx, r, fill);
  ctx.fillStyle = !enabled ? '#78808a' : primary ? '#1a1a1a' : INK;
  ctx.font = '26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

export function clear(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#101820';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
}

/** 配置の場面。canChoose（出撃を選べる）のとき、上段は左「出撃を 選ぶ」・右「始める」に分かれる */
export function drawPlacement(ctx: CanvasRenderingContext2D, state: BattleState, canChoose: boolean): void {
  ctx.fillStyle = 'rgba(16, 24, 32, 0.35)';
  ctx.fillRect(0, 0, LOGICAL_W, BOTTOM_PANEL_Y);

  // 置ける範囲を見せる。境界の線より下が置ける側
  const edgeY = mapToLogical({ x: 0, y: state.stage.placement.minY }).y;
  ctx.fillStyle = 'rgba(255, 212, 121, 0.12)';
  ctx.fillRect(0, edgeY, LOGICAL_W, BOTTOM_PANEL_Y - edgeY);
  ctx.strokeStyle = '#ffd479';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(0, edgeY);
  ctx.lineTo(LOGICAL_W, edgeY);
  ctx.stroke();
  ctx.setLineDash([]);

  // 勝ちの条件の札（見本で依頼者と合わせた形）。着くは、マップにゴールの旗が見えるので出さない
  if (state.stage.victory.type !== 'reach') {
    const foes = state.units.filter((u) => u.side === 'enemy' && !u.retired && u.hp > 0).map((u) => mapToLogical(u.pos));
    const cy = conditionCardY(foes, edgeY);
    ctx.fillStyle = 'rgba(16, 24, 32, 0.92)';
    ctx.beginPath();
    ctx.roundRect(CONDITION_CARD_X, cy, CONDITION_CARD_W, CONDITION_CARD_H, 10);
    ctx.fill();
    ctx.strokeStyle = '#ffd479';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9fb3c4';
    ctx.font = '16px sans-serif';
    ctx.fillText('この 戦いで 勝つには', LOGICAL_W / 2, cy + 20);
    ctx.fillStyle = INK;
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(victoryLabel(state.stage.victory), LOGICAL_W / 2, cy + 52);
    ctx.textAlign = 'left';
  }

  if (canChoose) {
    button(ctx, SORTIE_BTN, '出撃を 選ぶ', true, false);
    button(ctx, START_BTN, '始める', true, true);
  } else {
    button(ctx, MESSAGE_BAR, '始める', true, true);
  }
}

export function drawBottomBar(
  ctx: CanvasRenderingContext2D,
  reg: Registry,
  state: BattleState,
  selected: string | null,
  escorts: Set<string>,
  images: ImageCache,
): void {
  ctx.fillStyle = 'rgba(16, 24, 32, 0.92)';
  ctx.fillRect(0, BOTTOM_PANEL_Y, LOGICAL_W, LOGICAL_H - BOTTOM_PANEL_Y);

  state.units
    .filter((u) => u.side === 'player')
    .slice(0, MAX_PARTY)
    .forEach((unit, i) => {
      const r = portraitSlot(i);
      panel(ctx, r, selected === unit.uid ? '#3a5f7d' : '#18222c');

      const def = lookupDef(reg, unit.defId) ?? FALLBACK_DEF;
      ctx.globalAlpha = unit.retired ? 0.4 : 1;
      const fh = FACE_PX.panel / 2;
      drawFace(ctx, { x: r.x + 4 + fh, y: r.y + 6 + fh }, fh, def, images);

      drawRoleBadge(ctx, roleBadgeIn(r), def, images);

      if (!unit.retired) {
        // 効いているバフの印。顔と HP バーの間の細い行に、はげます・結界の順に並べる。
        // 顔の右横（y 30〜42）は護衛対象の金色の三角が使うので避ける
        const buffs = activeBuffs(unit, state.time);
        let bx = r.x + 34;
        for (const k of ['cheer', 'ward'] as const) {
          if (!buffs[k]) continue;
          drawUpTriangle(ctx, bx, r.y + 54, 9, 7, BUFF_COLOR[k]);
          bx += 12;
        }
      }

      const bar = hpBarIn(r);
      ctx.fillStyle = '#000';
      ctx.fillRect(bar.x, bar.y, bar.w, bar.h);
      ctx.fillStyle = unit.retired ? '#666' : '#5ad06a';
      ctx.fillRect(bar.x, bar.y, bar.w * Math.max(0, unit.hp / unit.maxHp), bar.h);

      ctx.globalAlpha = 1;

      if (unit.skillId !== null && !unit.retired) {
        const total = skillParam(reg, unit.skillId, 'cooldown', DEFAULT_SKILL_COOLDOWN);
        const remaining = Math.max(0, unit.skillCooldownUntil - state.time);
        const ratio = total > 0 ? 1 - remaining / total : 1;
        ctx.fillStyle = '#000';
        const gy = bar.y + bar.h + 1;
        ctx.fillRect(bar.x, gy, bar.w, 5);
        ctx.fillStyle = '#ffd479';
        ctx.fillRect(bar.x, gy, bar.w * Math.max(0, Math.min(1, ratio)), 5);

        // 押せば技が出る状態を縁で示す。押せない理由を文字で出す代わり
        // 配置フェーズは全員 time===0 かつクールダウン未消化で「発動可能」に見えてしまうため、戦闘フェーズ限定にする
        if (state.phase === 'battle' && remaining <= 0) {
          ctx.save();
          ctx.globalAlpha = readyGlowAlpha(state.time);
          ctx.strokeStyle = '#ffd479';
          ctx.lineWidth = 4;
          ctx.strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
          ctx.restore();
        }
      }

      if (unit.retired) {
        ctx.fillStyle = '#ff9a9a';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('倒れた', r.x + r.w / 2, r.y + r.h - 3);
        ctx.textAlign = 'left';
      }

      if (escorts.has(unit.defId)) {
        ctx.fillStyle = '#ffd479';
        ctx.beginPath();
        // 顔（左上 40px）・クラス（右上）・HP バー（下）に重ならない、顔の右横に置く
        ctx.moveTo(r.x + 53, r.y + 30);
        ctx.lineTo(r.x + 47, r.y + 42);
        ctx.lineTo(r.x + 59, r.y + 42);
        ctx.closePath();
        ctx.fill();
      }
    });
}

/** 戦闘中のセリフ。下パネルの上段に出し、時間は止めない */
export function drawSpeechBar(
  ctx: CanvasRenderingContext2D,
  reg: Registry,
  speech: Speech,
  images: ImageCache,
): void {
  const r = MESSAGE_BAR;
  panel(ctx, r, '#f7f3e6');

  const def = lookupDef(reg, speech.defId) ?? FALLBACK_DEF;
  drawFace(ctx, { x: r.x + 36, y: r.y + r.h / 2 }, FACE_PX.large / 2, def, images);

  ctx.fillStyle = '#1a1a1a';
  ctx.font = `${SPEECH_FONT_PX}px sans-serif`;
  const lines = speechLines(speech.text).slice(0, SPEECH_MAX_LINES);
  // 行数によらず縦中央に来るように、上端からの余白を行数から出す
  const top = r.y + (r.h - lines.length * SPEECH_LINE_H) / 2 + SPEECH_FONT_PX * 0.875;
  lines.forEach((line, i) => {
    ctx.fillText(line, r.x + SPEECH_BODY_X, top + i * SPEECH_LINE_H);
  });
}

/** 仲間が倒れたときの帯。マップの上に重ね、顔・名前・最期の言葉を大きく出す。自動で消えるので操作は受けない */
export const FALLEN_BANNER = { x: 0, y: 300, w: LOGICAL_W, h: 150 };

export function drawFallenBanner(
  ctx: CanvasRenderingContext2D,
  reg: Registry,
  banner: FallenBanner,
  images: ImageCache,
): void {
  const r = FALLEN_BANNER;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = INK;
  ctx.fillRect(r.x, r.y, r.w, 2);
  ctx.fillRect(r.x, r.y + r.h - 2, r.w, 2);

  const def = lookupDef(reg, banner.defId) ?? { ...FALLBACK_DEF, name: banner.defId };
  drawFace(ctx, { x: r.x + 24 + FACE_PX.large / 2, y: r.y + r.h / 2 }, FACE_PX.large / 2, def, images);

  const bodyX = r.x + 24 + FACE_PX.large + 24;
  ctx.fillStyle = INK;
  ctx.font = '20px sans-serif';
  ctx.fillText(def.name, bodyX, r.y + 42);
  ctx.font = '30px sans-serif';
  const lines = banner.text === null ? ['倒れた……'] : banner.text.split('\n');
  // 帯の高さに収まる 2 行まで（最期の言葉は 2 行以内。lines のテストが見る）
  lines.slice(0, 2).forEach((line, i) => {
    ctx.fillText(line, bodyX, r.y + 88 + i * 38);
  });
}

/** 会話フェーズのウィンドウ。背景のマップは呼び出し側が先に描いておく */
export function drawTalk(
  ctx: CanvasRenderingContext2D,
  reg: Registry,
  state: TalkState,
  canSkip: boolean,
  images: ImageCache,
): void {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  if (canSkip) button(ctx, BTN.skip, '飛ばす');

  const r = TALK_WINDOW;
  panel(ctx, r, '#f7f3e6');

  const speaker = currentSpeaker(state);
  // 地の文は顔の丸も名前も出さず、本文を左端から描く
  const bodyX = r.x + (speaker === null ? TALK_PAD : TALK_BODY_X);

  if (speaker !== null) {
    const info = lookupSpeaker(reg, speaker) ?? { ...FALLBACK_DEF, name: speaker };
    drawFace(ctx, { x: r.x + 54, y: r.y + 60 }, FACE_PX.large / 2, info, images);
    ctx.fillStyle = '#1a1a1a';
    ctx.font = '20px sans-serif';
    ctx.fillText(info.name, bodyX, r.y + 34);
  }

  ctx.fillStyle = '#1a1a1a';
  ctx.font = TALK_FONT;
  visibleLines(state).forEach((line, i) => {
    ctx.fillText(line, bodyX, r.y + 74 + i * TALK_LINE_H);
  });

  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#666';
  ctx.textAlign = 'right';
  if (pageCount(state) > 1) {
    ctx.fillText(`${state.page + 1} / ${pageCount(state)}`, r.x + r.w - 20, r.y + r.h - 18);
  } else {
    ctx.fillText('タップで 次へ', r.x + r.w - 20, r.y + r.h - 18);
  }
  ctx.textAlign = 'left';
}

export function drawLoadErrors(ctx: CanvasRenderingContext2D, errors: ValidationError[]): void {
  clear(ctx);
  ctx.fillStyle = '#ff9a9a';
  ctx.font = '28px sans-serif';
  ctx.fillText('データの 読み込みに 失敗しました', 40, 80);
  ctx.fillStyle = INK;
  ctx.font = '13px monospace';
  errors.slice(0, 20).forEach((e, i) => {
    ctx.fillText(`${e.file} ${e.path}: ${e.reason}`, 40, 130 + i * 20);
  });
  if (errors.length > 20) {
    ctx.fillText(`ほか ${errors.length - 20} 件`, 40, 130 + 20 * 20);
  }
}
