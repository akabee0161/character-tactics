import { MAX_PARTY } from '../../core/constants';
import { DEFAULT_SKILL_COOLDOWN } from '../../core/skills';
import type { BattleState } from '../../core/types';
import { skillParam } from '../../engine/registry';
import type { Registry } from '../../engine/registry';
import { BUFF_COLOR, activeBuffs, drawUpTriangle } from '../../render/buff-marks';
import { defOrFallback } from '../../render/def-fallback';
import { readyGlowAlpha } from '../../render/effects';
import type { ImageCache } from '../../render/images';
import { FACE_PX, drawFace, drawRoleBadge } from '../../render/sprites';
import { LOGICAL_H, LOGICAL_W } from '../../render/viewport';
import { BOTTOM_PANEL_Y, hpBarIn, portraitSlot, roleBadgeIn } from '../../ui/layout';
import { panel } from './widgets';

/** 下の帯（出撃した仲間の顔・HP・技の溜まり）。配置・戦闘・レベルアップの画面が使う */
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

      const def = defOrFallback(reg, unit.defId);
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
