import type { BattleState } from '../../core/types';
import { upcomingWarnings } from '../../core/spawns';
import { nowMs } from '../clock';
import { victoryLabel, victoryProgress } from '../objective-text';
import { LOGICAL_W, MAP_ORIGIN, mapToLogical } from '../viewport';
import { COLORS } from './palette';

/** 角の丸い札を描く。x は左端、y は 7、高さ 36 */
function fillPill(ctx: CanvasRenderingContext2D, x: number, w: number, fill: string, border: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, 7, w, 36, 18);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** 上の帯の右上の札（戦闘の始まりは勝ちの条件、戦闘中は残り）。right は右端の x。札の左端の x を返す */
function drawBarPill(ctx: CanvasRenderingContext2D, text: string, right: number, color: string, border: string): number {
  ctx.font = '20px sans-serif';
  const w = ctx.measureText(text).width + 28;
  fillPill(ctx, right - w, w, '#1d2c3a', border);
  ctx.fillStyle = color;
  ctx.fillText(text, right - w + 14, MAP_ORIGIN.y / 2);
  return right - w;
}

export function drawTopBar(ctx: CanvasRenderingContext2D, state: BattleState): void {
  ctx.fillStyle = COLORS.bar;
  ctx.fillRect(0, 0, LOGICAL_W, MAP_ORIGIN.y);
  ctx.fillStyle = COLORS.text;
  ctx.font = '20px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(state.stage.name, 16, MAP_ORIGIN.y / 2);

  const cond = state.stage.victory;
  if (state.phase === 'placement') {
    // 戦闘の始まり: 勝ちの条件（戦闘中は「残り」に変わる）
    drawBarPill(ctx, victoryLabel(cond), LOGICAL_W - 14, COLORS.goal, COLORS.goal);
    return;
  }
  const progress = victoryProgress(state);
  const progressLeft = progress === null ? LOGICAL_W : drawBarPill(ctx, progress, LOGICAL_W - 14, COLORS.text, '#3a566e');
  if (cond.type === 'survive') {
    // 進みの線。残り時間の色は変えない（時間が迫るほど勝ちに近いので、危険な色にしない）
    ctx.fillStyle = '#2a3744';
    ctx.fillRect(0, MAP_ORIGIN.y - 4, LOGICAL_W, 4);
    ctx.fillStyle = COLORS.goal;
    ctx.fillRect(0, MAP_ORIGIN.y - 4, LOGICAL_W * Math.min(1, state.time / cond.seconds), 4);
  }
  if (state.phase === 'battle' && upcomingWarnings(state.stage, state.wavesSpawned, state.time).length > 0) {
    ctx.font = 'bold 20px sans-serif';
    const text = '増援が 来る！';
    const w = ctx.measureText(text).width + 28;
    // 中央に出す。「ボスの 体力」のように右の札が長いときは、重ならないように左へ寄せる
    const x = Math.min((LOGICAL_W - w) / 2, progressLeft - 8 - w);
    fillPill(ctx, x, w, '#4a1c1c', COLORS.alert);
    ctx.fillStyle = '#ffb3b3';
    ctx.fillText(text, x + 14, MAP_ORIGIN.y / 2);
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
    ctx.font = '18px sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    const label = `${Math.ceil(w.secondsLeft)}秒`;
    ctx.strokeText(label, p.x, p.y - 38);
    ctx.fillStyle = '#ffb3b3';
    ctx.fillText(label, p.x, p.y - 38);
    ctx.textAlign = 'left';
  }
}
