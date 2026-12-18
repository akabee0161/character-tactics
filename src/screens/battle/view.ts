import { defOrFallback } from '../../render/def-fallback';
import type { Registry } from '../../engine/registry';
import { drawBattle } from '../../render/battle/draw-battle';
import { drawDebugOverlay } from '../../render/battle/debug-overlay';
import type { ImageCache } from '../../render/images';
import { FACE_PX, drawFace } from '../../render/sprites';
import { LOGICAL_W } from '../../render/viewport';
import { debugLabel } from '../shared/debug';
import { currentBanner } from '../shared/fallen';
import type { FallenBanner } from '../shared/fallen';
import { MESSAGE_BAR } from '../shared/layout';
import { SPEECH_BODY_X, SPEECH_FONT_PX, SPEECH_LINE_H, SPEECH_MAX_LINES, speechLines } from './layout';
import { drawBottomBar } from '../shared/hud';
import { INK, panel } from '../shared/widgets';
import type { Speech } from '../shared/speech';
import type { App } from '../shared/app';
import { drawMapDragPreview } from '../shared/map-pointer';
import type { BattleSession } from '../shared/session';

/** 戦闘の画面。マップ・下の帯・（?debug の表示）・セリフ・倒れた仲間の帯・ドラッグの予告の順に描く */
export function drawBattleScreen(app: App, s: BattleSession, ctx: CanvasRenderingContext2D, images: ImageCache): void {
  const battle = s.battle;
  drawBattle(ctx, app.reg, battle, s.selected, s.effects, s.escorts, images, s.anim);
  drawBottomBar(ctx, app.reg, battle, s.selected, s.escorts, images);
  if (app.services.debug) drawDebugOverlay(ctx, app.reg, battle, s.anim, debugLabel(app.services.debugClock));
  if (s.speech.current !== null) drawSpeechBar(ctx, app.reg, s.speech.current, images);
  const banner = currentBanner(s.fallen);
  if (banner !== null) drawFallenBanner(ctx, app.reg, banner, images);
  drawMapDragPreview(app, s, ctx, images);
}

/** 戦闘中のセリフ。下パネルの上段に出し、時間は止めない */
function drawSpeechBar(
  ctx: CanvasRenderingContext2D,
  reg: Registry,
  speech: Speech,
  images: ImageCache,
): void {
  const r = MESSAGE_BAR;
  panel(ctx, r, '#f7f3e6');

  const def = defOrFallback(reg, speech.defId);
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

function drawFallenBanner(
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

  const def = defOrFallback(reg, banner.defId);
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
