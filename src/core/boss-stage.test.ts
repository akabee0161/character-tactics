/** ステージ 20 と大魔法使いの、本物のデータに対する決まり（強さの数字を直しても守る） */
import { describe, expect, it } from 'vitest';
import { escapePoint } from '../balance/bot';
import { computeDamage } from './combat';
import { cellCenter } from './field';
import { step } from './sim';
import { beginBattle, createBattleState, statsForLevel } from './state';
import { testRegistry } from './testing';
import type { Vec2 } from './types';

const reg = testRegistry();
const stage = () => reg.stages.find((s) => s.id === 'stage20')!;
const boss = () => reg.enemies.get('boss01')!;
const allies = () => [...reg.units.values()];
/** レベル上げが 1 足りなくても耐える */
const statsAt = (def: ReturnType<typeof allies>[number]) => statsForLevel(def, stage().expectedLevel - 1, reg.growth.hpScale);

describe('ステージ 20', () => {
  it('ボスを倒せば勝ちで、ボスは動かず、逃げない', () => {
    expect(stage().victory).toEqual({ type: 'boss', defId: 'boss01' });
    expect(stage().enemies.find((e) => e.defId === 'boss01')!.ai).toEqual({ kind: 'static' });
    expect(boss().fleeAtHpRatio).toBeNull();
  });

  it('弓兵は、最初の敵にも波にもいない', () => {
    const ids = [...stage().enemies, ...stage().waves.flatMap((w) => w.enemies)].map((e) => e.defId);
    expect(ids.filter((id) => id.startsWith('yumihei'))).toEqual([]);
  });

  it('大魔法 1 回では、どの仲間も倒れない', () => {
    for (const def of allies()) {
      const { maxHp, resist } = statsAt(def);
      expect(maxHp, def.id).toBeGreaterThan(Math.max(1, boss().spell!.power - resist));
    }
  });

  it('弾を続けて 4 発受けても、どの仲間も倒れない', () => {
    for (const def of allies()) {
      const { maxHp, resist } = statsAt(def);
      const bolt = computeDamage({
        power: boss().power, guard: 0, resist, ignoresGuard: false, attackKind: boss().attack,
        bowDamageCap: null, bondBonus: 0, neraiuchi: false, targetFunbaru: false,
      });
      expect(bolt * 4, def.id).toBeLessThan(maxHp);
    }
  });

  it('どこに赤い丸が出ても、一番遅い仲間が真ん中から歩いて出られる', () => {
    const slowest = allies().reduce((a, b) => (b.speed < a.speed ? b : a));
    const spell = boss().spell!;
    const dt = 1 / 60;
    const noticeAt = 0.5; // 人が気づくまでの遅れ（秒）
    const probe = { ...stage(), roster: [slowest.id], waves: [], defeat: [{ type: 'allPlayerUnitsLost' as const }] };
    const grid = createBattleState(reg, probe, { units: {}, members: [], claimed: [] }, 1).grid;
    const caught: Vec2[] = [];
    for (let i = 0; i < grid.walkable.length; i++) {
      if (grid.walkable[i] !== true) continue;
      const state = createBattleState(reg, probe, { units: {}, members: [], claimed: [] }, 1);
      beginBattle(state);
      // 敵のいない戦場にする。使い手だけは、予告が消えないようにマップの外に残す
      state.units = state.units.filter((u) => u.side === 'player' || u.defId === 'boss01');
      const caster = state.units.find((u) => u.defId === 'boss01')!;
      caster.pos = { x: -1000, y: -1000 };
      const u = state.units.find((x) => x.side === 'player')!;
      u.pos = cellCenter(grid, i);
      state.spell = { casterUid: caster.uid, pos: { ...u.pos }, radius: spell.radius, power: spell.power, startedAt: 0, landsAt: spell.warn };
      let ordered = false;
      while (state.spell !== null) {
        const commands = [];
        if (!ordered && state.time >= noticeAt) {
          ordered = true;
          const dest = escapePoint(state.grid, u.pos, state.spell, u.flying);
          if (dest !== null) commands.push({ type: 'move' as const, uid: u.uid, dest });
        }
        step(state, commands, dt);
      }
      if (u.hp < u.maxHp) caught.push(cellCenter(grid, i));
    }
    expect(caught).toEqual([]);
  });
});
