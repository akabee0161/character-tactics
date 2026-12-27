import { describe, expect, it } from 'vitest';
import { applyDamage, mistRate } from './damage';
import { pickDialogue } from './dialogue';
import { skillHit } from './skills';
import { MIST_RAGE_FROM, MIST_RAGE_STEP, mistRage, updateSpell } from './spell';
import { createBattleState } from './state';
import { testRegistry } from './testing';
import { GARUM_ITEMS, ZARUBA_ITEMS } from './story';
import type { BattleState, HitSource, Unit } from './types';
import { expectedSave } from '../balance/party';

const reg = testRegistry();
const stage = reg.stages.find((s) => s.id === 'stage20')!;

function battle(items: readonly string[]): { state: BattleState; boss: Unit; self: Unit } {
  const state = createBattleState(reg, stage, { ...expectedSave(reg, stage, 24, 1), items }, 1);
  return { state, boss: state.units.find((u) => u.defId === 'boss01')!, self: state.units.find((u) => u.defId === 'roran')! };
}
const source = (self: Unit): HitSource => ({
  uid: self.uid, defId: self.defId, attack: 'melee', pos: { ...self.pos }, neraiuchi: false, power: 50, bondBonus: 0, ignoresGuard: false,
});

describe('ザルバの黒い霧の守り', () => {
  it('ザルバ用のアイテムの数で倍率が変わり、3 つで 1 倍。ガルム用は数えない', () => {
    const rates = [0, 1, 2, 3].map((n) => {
      const { state, boss } = battle([...GARUM_ITEMS, ...ZARUBA_ITEMS.slice(0, n)]);
      return mistRate(state, boss);
    });
    expect(rates[3]).toBe(1);
    expect(rates[0]).toBeGreaterThan(0);
    expect(rates[0]!).toBeLessThanOrEqual(rates[1]!);
    expect(rates[1]!).toBeLessThanOrEqual(rates[2]!);
    expect(rates[2]!).toBeLessThan(0.5);
  });

  it('通常の攻撃にも技にも掛かり、最低 1 は入る', () => {
    const full = battle(ZARUBA_ITEMS);
    const none = battle([]);
    const [a, b] = [full, none].map(({ state, boss, self }) => applyDamage(state, source(self), boss));
    expect(a).toBe(50 - full.boss.guard);
    expect(b).toBe(Math.max(1, Math.round(a! * mistRate(none.state, none.boss))));
    for (const { state, boss, self } of [full, none]) {
      const before = boss.hp;
      skillHit(state, self, boss, 40, self.pos);
      expect(before - boss.hp).toBe(Math.max(1, Math.round(40 * mistRate(state, boss))));
      skillHit(state, self, boss, 1, self.pos);
      expect(state.events.filter((e) => e.type === 'hit').at(-1)).toMatchObject({ amount: 1 });
    }
  });

  it('守りの無い敵と仲間には掛からない', () => {
    const { state, self } = battle([]);
    const foe = state.units.find((u) => u.defId === 'tatemochi')!;
    expect(mistRate(state, foe)).toBe(1);
    expect(mistRate(state, self)).toBe(1);
    applyDamage(state, source(self), foe);
    expect(state.events.some((e) => e.type === 'mistBlocked')).toBe(false);
    expect(state.events.at(-1)).not.toHaveProperty('mist');
  });

  it('守りがある間だけ、時間がたつと大魔法が大きく強くなる', () => {
    const rage = (items: readonly string[], time: number): number => {
      const { state, boss } = battle(items);
      state.time = time;
      return mistRage(state, boss);
    };
    expect(rage(['water', 'bell'], MIST_RAGE_FROM)).toBe(1);
    expect(rage(['water', 'bell'], MIST_RAGE_FROM + MIST_RAGE_STEP * 2)).toBe(3);
    expect(rage(ZARUBA_ITEMS, 9999)).toBe(1);
  });

  it('強くなった分は、実際に出る大魔法の丸の広さと威力に掛かる', () => {
    const cast = (items: readonly string[]) => {
      const { state } = battle(items);
      state.time = MIST_RAGE_FROM + MIST_RAGE_STEP;
      state.nextSpellAt = state.time;
      updateSpell(state);
      return [state.spell!.radius, state.spell!.power];
    };
    const { radius, power } = reg.enemies.get('boss01')!.spell!;
    expect(cast(ZARUBA_ITEMS)).toEqual([radius, power]);
    expect(cast(['water'])).toEqual([radius * 2, power * 2]);
  });

  it('はじいたことを、命中のしるしと、1 回だけのセリフで伝える', () => {
    const { state, boss, self } = battle([]);
    applyDamage(state, source(self), boss);
    skillHit(state, self, boss, 40, self.pos);
    expect(state.events.filter((e) => e.type === 'hit' && e.mist)).toHaveLength(2);
    expect(state.events.filter((e) => e.type === 'mistBlocked')).toHaveLength(1);
    const said = pickDialogue(reg, state.events);
    expect(said.map((d) => [d.speaker.id, d.text])).toContainEqual(['roran', '黒い霧が、\n攻撃をはじいた！']);
  });
});
