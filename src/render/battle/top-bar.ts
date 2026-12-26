import { formatClearTime } from '../../core/clear-time';
import type { BattleState } from '../../core/types';
import { upcomingWarnings } from '../../core/spawns';
import { nowMs } from '../clock';
import { goalPillParts } from '../goal-parts';
import { drawInline, inlineWidth } from '../inline';
import type { InlineEnv, InlinePart } from '../inline';
import { victoryProgress } from '../objective';
import type { VictoryProgress } from '../objective';
import { LOGICAL_W, MAP_ORIGIN, mapToLogical } from '../viewport';
import { COLORS } from './palette';

const PILL_GAP = 8;

/** 角の丸い札（高さ 36）に絵と文字を並べる。right は右端の x。札の左端の x を返す */
function drawPill(
  ctx: CanvasRenderingContext2D, env: InlineEnv, parts: readonly InlinePart[], right: number, fill: string, border: string,
): number {
  const w = inlineWidth(ctx, parts, PILL_GAP) + 28;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(right - w, 7, w, 36, 18);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.stroke();
  drawInline(ctx, env, parts, { x: right - w + 14, cy: MAP_ORIGIN.y / 2, gap: PILL_GAP });
  return right - w;
}

/** 戦闘中の「残り」。時計と時間・どくろと数・ボスの顔と減る棒 */
function progressParts(p: VictoryProgress): InlinePart[] {
  switch (p.type) {
    case 'time': return [{ icon: 'clock', size: 24, color: COLORS.text }, { text: formatClearTime(p.seconds), px: 20, color: COLORS.text }];
    case 'foes': return [{ icon: 'skull', size: 24, color: COLORS.text }, { text: `×${p.count}`, px: 20, color: COLORS.text }];
    case 'boss': return [{ face: p.defId, size: 30, round: true, ring: COLORS.goal }, { bar: p.ratio, w: 140, h: 16, color: COLORS.alert }];
  }
}

export function drawTopBar(ctx: CanvasRenderingContext2D, env: InlineEnv, state: BattleState): void {
  ctx.fillStyle = COLORS.bar;
  ctx.fillRect(0, 0, LOGICAL_W, MAP_ORIGIN.y);
  const pillRight = LOGICAL_W - 14;
  drawInline(ctx, env, [{ text: state.stage.name, px: 20, color: COLORS.text }], { x: 16, cy: MAP_ORIGIN.y / 2, maxW: 190 });

  const cond = state.stage.victory;
  if (state.phase === 'placement') {
    // 戦闘の始まり: 勝ちの条件（戦闘中は「残り」に変わる）
    drawPill(ctx, env, goalPillParts(state), pillRight, '#1d2c3a', COLORS.goal);
    return;
  }
  const progress = victoryProgress(state);
  const progressLeft = progress === null ? LOGICAL_W : drawPill(ctx, env, progressParts(progress), pillRight, '#1d2c3a', '#3a566e');
  if (cond.type === 'survive') {
    // 進みの線。残り時間の色は変えない（時間が迫るほど勝ちに近いので、危険な色にしない）
    ctx.fillStyle = '#2a3744';
    ctx.fillRect(0, MAP_ORIGIN.y - 4, LOGICAL_W, 4);
    ctx.fillStyle = COLORS.goal;
    ctx.fillRect(0, MAP_ORIGIN.y - 4, LOGICAL_W * Math.min(1, state.time / cond.seconds), 4);
  }
  const warning = state.phase === 'battle' ? upcomingWarnings(state.stage, state.wavesSpawned, state.time)[0] : undefined;
  if (warning !== undefined) {
    // 増援: 「！」と、来る敵の顔。右の札と重ならないように、その左に置く
    const parts: InlinePart[] = [
      { text: '！', px: 24, color: '#ffb3b3', bold: true }, { face: warning.defId, size: 28, round: true }, { icon: 'arrow', size: 18, color: '#ffb3b3' },
    ];
    ctx.save();
    ctx.globalAlpha = 0.85 + 0.15 * Math.sin(nowMs() / 130);
    drawPill(ctx, env, parts, Math.min(LOGICAL_W / 2 + 60, progressLeft - 8), '#4a1c1c', COLORS.alert);
    ctx.restore();
  }
}

/** 増援の警告の印。出る場所に赤い輪と「！」と残り秒（波が出る WAVE_WARN_SECONDS 秒前から、出るまで） */
export function drawWaveWarnings(ctx: CanvasRenderingContext2D, state: BattleState): void {
  if (state.phase !== 'battle') return;
  const pulse = 1 + 0.1 * Math.sin(nowMs() / 130);
  for (const w of upcomingWarnings(state.stage, state.wavesSpawned, state.time)) {
    const p = mapToLogical(w.pos);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(255, 90, 90, 0.18)';
    ctx.strokeStyle = COLORS.alert;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('！', 0, 1);
    ctx.restore();
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    const label = `${Math.ceil(w.secondsLeft)}`;
    ctx.strokeText(label, p.x, p.y - 38);
    ctx.fillStyle = '#ffb3b3';
    ctx.fillText(label, p.x, p.y - 38);
    ctx.textAlign = 'left';
  }
}
