import { beforeEach, describe, expect, it } from 'vitest';
import { beginBattle, createBattleState, statsForLevel } from './state';
import { isFunbaruActive } from './combat';
import { skillParam } from '../engine/registry';
import { canUseSkill, limitReach, skillAmount, useSkill, FUNBARU_DURATION, SKILL_EFFECTS, SKILL_EFFECT_IDS } from './skills';
import { attackPower } from './sim';
import { effectiveResist } from './damage';
import { testRegistry } from './testing';
import { NO_BONUS } from './types';
import type { BattleState, CharProgress, StageDef, Unit } from './types';

/** keepStartLock が偽のときは、戦闘の開始から使えない時間（startCooldown）を外して、技が使える状態から始める */
function fresh(stage?: StageDef, keepStartLock = false): BattleState {
  const reg = testRegistry();
  const progress: Record<string, CharProgress> = {};
  for (const id of reg.units.keys()) progress[id] = { level: 1, xp: 0 };
  const s = createBattleState(reg, stage ?? reg.stages[0]!, { units: progress, members: [], claimed: [] }, 1);
  beginBattle(s);
  if (!keepStartLock) for (const u of s.units) u.skillCooldownUntil = 0;
  return s;
}

function addEnemy(s: BattleState, x: number, y: number, hp = 12): Unit {
  const def = s.reg.enemies.get('narazumono')!;
  const uid = `e${s.nextEnemyUid++}`;
  const e: Unit = {
    uid, defId: 'narazumono', kindId: 'narazumono', side: 'enemy', controller: 'ai', combat: def.combat,
    pos: { x, y }, hp, maxHp: 12, power: def.power, guard: def.guard, resist: def.resist, ignoresGuard: def.ignoresGuard,
    attack: def.attack, range: def.range, attackInterval: def.attackInterval, speed: def.speed,
    bowDamageCap: def.bowDamageCap, skillId: def.skillId,
    level: 1, xp: 0,
    statBonus: { ...NO_BONUS }, stagePower: 0, cheerUntil: -1, cheerPower: 0, wardUntil: -1, wardResist: 0, flying: false, tauntUntil: -1, persuasion: null,
    goalPos: null, goalField: null, engagedWith: null, closingOn: null, attackCooldown: 0, retired: false, xpCarry: 0,
    windup: 0, pendingHit: null,
    ai: { def: { kind: 'aggressive' }, mode: 'idle', alerted: false, targetUid: null, home: { x, y }, spottedAt: null },
    skillCooldownUntil: 0, funbaruUntil: -1, neraiuchiArmed: false, pinchShown: false,
    seenDefIds: [], lastHitBy: null, damagedBy: [],
  };
  s.units.push(e);
  return e;
}

function unitOf(s: BattleState, defId: string): Unit {
  const u = s.units.find((x) => x.defId === defId && x.side === 'player');
  if (!u) throw new Error(`いない: ${defId}`);
  return u;
}

describe('canUseSkill', () => {
  let s: BattleState;
  beforeEach(() => {
    s = fresh();
  });

  it('バトル中で未使用なら使える', () => {
    expect(canUseSkill(s, unitOf(s, 'roran').uid)).toBe(true);
  });

  it('使うとクールダウン中は使えない', () => {
    const uid = unitOf(s, 'roran').uid;
    useSkill(s, uid);
    expect(canUseSkill(s, uid)).toBe(false);
  });

  it('クールダウンが明けると再び使える', () => {
    const uid = unitOf(s, 'roran').uid;
    useSkill(s, uid);
    const cooldown = s.reg.skills.get('funbaru')!.params.cooldown!;
    s.time += cooldown;
    expect(canUseSkill(s, uid)).toBe(true);
  });

  it('たいきゃく中は使えない', () => {
    const roran = unitOf(s, 'roran');
    roran.retired = true;
    expect(canUseSkill(s, roran.uid)).toBe(false);
  });

  it('battle フェーズでなければ使えない', () => {
    s.phase = 'placement';
    expect(canUseSkill(s, unitOf(s, 'roran').uid)).toBe(false);
  });
});

describe('ふんばる', () => {
  it('5 秒間の効果が付き、skill イベントが出る', () => {
    const s = fresh();
    s.time = 10;
    const roran = unitOf(s, 'roran');
    expect(useSkill(s, roran.uid)).toBe(true);
    expect(unitOf(s, 'roran').funbaruUntil).toBe(10 + FUNBARU_DURATION);
    expect(s.events).toContainEqual({
      type: 'skill', uid: roran.uid, defId: 'roran', skillId: 'funbaru',
      fromPos: roran.pos, toPos: roran.pos, aim: null, affected: [],
    });
  });

  it('isFunbaruActive は期限内だけ true', () => {
    const s = fresh();
    const roran = unitOf(s, 'roran');
    useSkill(s, roran.uid);
    expect(isFunbaruActive(unitOf(s, 'roran'), 4.9)).toBe(true);
    expect(isFunbaruActive(unitOf(s, 'roran'), 5.1)).toBe(false);
  });
});

describe('ねらいうち', () => {
  it('次の一撃に効果が乗る', () => {
    const s = fresh();
    const ines = unitOf(s, 'ines');
    expect(useSkill(s, ines.uid)).toBe(true);
    expect(unitOf(s, 'ines').neraiuchiArmed).toBe(true);
  });
});

describe('おまじない', () => {
  it('範囲内で HP 割合がいちばん低い味方を回復する', () => {
    const s = fresh();
    unitOf(s, 'mist').pos = { x: 100, y: 16 };
    const roran = unitOf(s, 'roran');
    roran.pos = { x: 150, y: 16 };
    roran.hp = 5;
    const gau = unitOf(s, 'gau');
    gau.pos = { x: 120, y: 16 };
    gau.hp = 20;
    useSkill(s, unitOf(s, 'mist').uid);
    expect(unitOf(s, 'roran').hp).toBe(5 + skillAmount(s.reg, 'omajinai', 'heal', 0, unitOf(s, 'mist').power));
    expect(unitOf(s, 'gau').hp).toBe(20);
  });

  it('回復すると heal イベントが出る', () => {
    const s = fresh();
    const mist = unitOf(s, 'mist');
    mist.pos = { x: 100, y: 16 };
    const roran = unitOf(s, 'roran');
    roran.pos = { x: 150, y: 16 };
    roran.hp = 5;
    useSkill(s, mist.uid);
    expect(s.events).toContainEqual({
      type: 'heal', targetPos: roran.pos, amount: skillAmount(s.reg, 'omajinai', 'heal', 0, mist.power),
      sourceUid: mist.uid, sourceDefId: 'mist', sourcePos: mist.pos,
    });
  });

  it('最大 HP を超えて回復しない', () => {
    const s = fresh();
    for (const u of s.units) if (u.side === 'player') u.pos = { x: 100, y: 16 };
    // hpScale に左右されないよう、最大 HP は数字で決める
    unitOf(s, 'ines').maxHp = 20;
    unitOf(s, 'ines').hp = 19;
    useSkill(s, unitOf(s, 'mist').uid);
    expect(unitOf(s, 'ines').hp).toBe(20);
  });

  it('範囲内に誰もいなければ自分を回復する', () => {
    const s = fresh();
    const mist = unitOf(s, 'mist');
    mist.pos = { x: 16, y: 16 };
    for (const u of s.units) if (u.side === 'player' && u.defId !== 'mist') u.pos = { x: 300, y: 80 };
    mist.hp = 5;
    useSkill(s, mist.uid);
    expect(unitOf(s, 'mist').hp).toBe(Math.min(mist.maxHp, 5 + skillAmount(s.reg, 'omajinai', 'heal', 0, mist.power)));
  });

  it('たいきゃく中の味方は対象にならない', () => {
    const s = fresh();
    for (const u of s.units) if (u.side === 'player') u.pos = { x: 100, y: 16 };
    const roran = unitOf(s, 'roran');
    roran.hp = 1;
    roran.retired = true;
    // hpScale に左右されないよう、最大 HP は数字で決める
    unitOf(s, 'ines').maxHp = 20;
    unitOf(s, 'ines').hp = 10;
    useSkill(s, unitOf(s, 'mist').uid);
    expect(unitOf(s, 'roran').hp).toBe(1);
    expect(unitOf(s, 'ines').hp).toBe(20);
  });
});

describe('かけぬける', () => {
  it('目的地まで移動し、経路上の敵にダメージを与える', () => {
    const s = fresh();
    const gau = unitOf(s, 'gau');
    gau.pos = { x: 80, y: 208 };
    const onPath = addEnemy(s, 160, 208);
    const offPath = addEnemy(s, 160, 272);
    expect(useSkill(s, gau.uid, { x: 200, y: 208 })).toBe(true);
    expect(unitOf(s, 'gau').pos).toEqual({ x: 200, y: 208 });
    expect(onPath.hp).toBe(onPath.maxHp - (skillAmount(s.reg, 'kakenukeru', 'damage', 0, gau.power)));
    expect(offPath.hp).toBe(offPath.maxHp);
    expect(s.events).toContainEqual({
      type: 'skill', uid: gau.uid, defId: 'gau', skillId: 'kakenukeru',
      fromPos: { x: 80, y: 208 }, toPos: { x: 200, y: 208 }, aim: { x: 200, y: 208 }, affected: [{ x: 160, y: 208 }],
    });
  });

  it('目的地の指定がなければ発動しない', () => {
    const s = fresh();
    const gau = unitOf(s, 'gau');
    expect(useSkill(s, gau.uid)).toBe(false);
    expect(canUseSkill(s, gau.uid)).toBe(true);
  });

  it('歩けない目的地なら発動しない', () => {
    const reg = testRegistry();
    // row6（y:192-224）の col6-8（x:192-288）を壁にする
    const stage: StageDef = {
      ...reg.stages[0]!,
      mapRows: reg.stages[0]!.mapRows.map((row, y) =>
        y === 6 ? `${row.slice(0, 6)}###${row.slice(9)}` : row,
      ),
    };
    const s = fresh(stage);
    const gau = unitOf(s, 'gau');
    gau.pos = { x: 160, y: 208 };
    expect(useSkill(s, gau.uid, { x: 224, y: 208 })).toBe(false);
    expect(canUseSkill(s, gau.uid)).toBe(true);
  });

  it('目的地は歩けても経路上に壁があれば発動しない', () => {
    const reg = testRegistry();
    const stage: StageDef = {
      ...reg.stages[0]!,
      mapRows: reg.stages[0]!.mapRows.map((row, y) =>
        y === 6 ? `${row.slice(0, 6)}###${row.slice(9)}` : row,
      ),
    };
    const s = fresh(stage);
    const gau = unitOf(s, 'gau');
    gau.pos = { x: 96, y: 208 };
    expect(useSkill(s, gau.uid, { x: 400, y: 208 })).toBe(false);
    expect(unitOf(s, 'gau').pos).toEqual({ x: 96, y: 208 });
    expect(canUseSkill(s, gau.uid)).toBe(true);
  });

  it('経路の途中で足元の箱が壁の角をかすめるなら発動しない', () => {
    const reg = testRegistry();
    // row6（y:192-224）の col6（x:192-224）だけを壁にする。
    // (184,196) から (196,189) は約14pxで途中の標本点が無く、真ん中で箱の右下が壁の左上の角に入る
    const stage: StageDef = {
      ...reg.stages[0]!,
      mapRows: reg.stages[0]!.mapRows.map((row, y) =>
        y === 6 ? `${row.slice(0, 6)}#${row.slice(7)}` : row,
      ),
    };
    const s = fresh(stage);
    const gau = unitOf(s, 'gau');
    gau.pos = { x: 184, y: 196 };
    expect(useSkill(s, gau.uid, { x: 196, y: 189 })).toBe(false);
    expect(unitOf(s, 'gau').pos).toEqual({ x: 184, y: 196 });
  });

  it('壁の脇を指すと、足元の箱がかからない位置まで寄せて移動する', () => {
    const reg = testRegistry();
    // row6（y:192-224）の col6-8（x:192-288）を壁にする。(190,208) は箱の右端 196 が壁にかかる
    const stage: StageDef = {
      ...reg.stages[0]!,
      mapRows: reg.stages[0]!.mapRows.map((row, y) =>
        y === 6 ? `${row.slice(0, 6)}###${row.slice(9)}` : row,
      ),
    };
    const s = fresh(stage);
    const gau = unitOf(s, 'gau');
    gau.pos = { x: 80, y: 208 };
    expect(useSkill(s, gau.uid, { x: 190, y: 208 })).toBe(true);
    expect(unitOf(s, 'gau').pos).toEqual({ x: 186, y: 208 });
  });

  it('倒した敵の lastHitBy が記録され、撃破功績が付く', () => {
    const s = fresh();
    const gau = unitOf(s, 'gau');
    gau.pos = { x: 80, y: 208 };
    const e = addEnemy(s, 160, 208, 3);
    expect(useSkill(s, gau.uid, { x: 260, y: 208 })).toBe(true);
    expect(e.lastHitBy).toBe(gau.uid);
  });

  it('交戦は解除される', () => {
    const s = fresh();
    const gau = unitOf(s, 'gau');
    gau.pos = { x: 80, y: 208 };
    gau.engagedWith = 'e1';
    useSkill(s, gau.uid, { x: 260, y: 208 });
    expect(unitOf(s, 'gau').engagedWith).toBeNull();
  });
});

describe('SKILL_EFFECTS', () => {
  it('skills.json の すべての id に こうかの じっそうが ある', () => {
    const reg = testRegistry();
    for (const id of reg.skills.keys()) {
      expect(SKILL_EFFECTS[id], `こうかの じっそうが ない skillId: ${id}`).toBeDefined();
    }
  });

  it('SKILL_EFFECT_IDS は SKILL_EFFECTS の キーと 一致する', () => {
    expect([...SKILL_EFFECT_IDS].sort()).toEqual(Object.keys(SKILL_EFFECTS).sort());
  });

  it('しらない skillId の ユニットは スキルを つかえない', () => {
    const s = fresh();
    const roran = unitOf(s, 'roran');
    roran.skillId = 'sonzaishinai';
    expect(useSkill(s, roran.uid)).toBe(false);
    expect(unitOf(s, 'roran').skillCooldownUntil).toBe(0);
  });

  it('ふんばりの もちじかんを skills.json から よむ', () => {
    const s = fresh();
    const roran = unitOf(s, 'roran');
    useSkill(s, roran.uid);
    expect(unitOf(s, 'roran').funbaruUntil).toBe(s.time + s.reg.skills.get('funbaru')!.params.duration!);
  });

  it('ふんばりの クールダウンを skills.json から よむ', () => {
    const s = fresh();
    const roran = unitOf(s, 'roran');
    useSkill(s, roran.uid);
    expect(unitOf(s, 'roran').skillCooldownUntil)
      .toBe(s.time + s.reg.skills.get('funbaru')!.params.cooldown!);
  });
});

describe('火の雨', () => {
  it('火の雨は半径の内側の敵だけに当たる', () => {
    const s = fresh();
    const caster = unitOf(s, 'ines');
    caster.skillId = 'hinoame';
    const a = addEnemy(s, 200, 208);
    const b = addEnemy(s, 230, 208);
    const far = addEnemy(s, 260, 208);
    expect(useSkill(s, caster.uid, { x: 200, y: 208 })).toBe(true);
    const rain = skillAmount(s.reg, 'hinoame', 'damage', 0, caster.power);
    expect(a.hp).toBe(a.maxHp - rain);
    expect(b.hp).toBe(b.maxHp - rain);
    expect(far.hp).toBe(far.maxHp);
    expect(s.events).toContainEqual(expect.objectContaining({ type: 'skill', skillId: 'hinoame' }));
  });

  it('火の雨は行き先が無いと出ない', () => {
    const s = fresh();
    const caster = unitOf(s, 'ines');
    caster.skillId = 'hinoame';
    expect(useSkill(s, caster.uid)).toBe(false);
    expect(canUseSkill(s, caster.uid)).toBe(true);
  });
});

describe('突き', () => {
  it('突きは前の一直線の敵に当たる', () => {
    const s = fresh();
    const lancer = unitOf(s, 'roran');
    lancer.skillId = 'tsuki';
    lancer.pos = { x: 80, y: 208 };
    const near = addEnemy(s, 120, 208);
    const far = addEnemy(s, 155, 208);
    const aside = addEnemy(s, 120, 238);
    lancer.engagedWith = near.uid;
    expect(useSkill(s, lancer.uid)).toBe(true);
    expect(near.hp).toBe(near.maxHp - (skillAmount(s.reg, 'tsuki', 'damage', 0, lancer.power)));
    expect(far.hp).toBe(far.maxHp - (skillAmount(s.reg, 'tsuki', 'damage', 0, lancer.power)));
    expect(aside.hp).toBe(aside.maxHp);
    expect(near.lastHitBy).toBe(lancer.uid);
    expect(unitOf(s, 'roran').pos).toEqual({ x: 80, y: 208 });
    expect(s.events).toContainEqual(expect.objectContaining({ type: 'skill', skillId: 'tsuki' }));
  });

  it('交戦中でなければ、長さの内で最寄りの敵の向きへ突く', () => {
    const s = fresh();
    const lancer = unitOf(s, 'roran');
    lancer.skillId = 'tsuki';
    lancer.pos = { x: 80, y: 208 };
    const north = addEnemy(s, 80, 208 - 70);
    const east = addEnemy(s, 80 + 40, 208);
    expect(useSkill(s, lancer.uid)).toBe(true);
    expect(east.hp).toBe(east.maxHp - (skillAmount(s.reg, 'tsuki', 'damage', 0, lancer.power)));
    expect(north.hp).toBe(north.maxHp);
  });

  it('相手と完全に同じ位置にいて向きが決まらないときは出ない（d === 0 の境界）', () => {
    const s = fresh();
    const lancer = unitOf(s, 'roran');
    lancer.skillId = 'tsuki';
    lancer.pos = { x: 80, y: 208 };
    const same = addEnemy(s, 80, 208);
    lancer.engagedWith = same.uid;
    expect(useSkill(s, lancer.uid)).toBe(false);
    expect(same.hp).toBe(same.maxHp);
  });

  it('突きは相手がいないと出ない', () => {
    const s = fresh();
    const lancer = unitOf(s, 'roran');
    lancer.skillId = 'tsuki';
    lancer.pos = { x: 80, y: 208 };
    addEnemy(s, 80 + 200, 208);
    expect(useSkill(s, lancer.uid)).toBe(false);
    expect(canUseSkill(s, lancer.uid)).toBe(true);
  });
});

describe('引きつける', () => {
  it('引きつけると tauntUntil が付き、範囲の敵の数を返す', () => {
    const s = fresh();
    const tank = unitOf(s, 'roran');
    tank.skillId = 'hikitsukeru';
    tank.pos = { x: 80, y: 208 };
    addEnemy(s, 150, 208);
    addEnemy(s, 400, 208);
    expect(useSkill(s, tank.uid)).toBe(true);
    expect(tank.tauntUntil).toBe(s.time + 6);
    expect(s.events).toContainEqual(expect.objectContaining({ type: 'skill', skillId: 'hikitsukeru' }));
  });
});

describe('はげます', () => {
  it('はげますは範囲の味方の攻撃力を上げ、時間で切れる', () => {
    const s = fresh();
    const caster = unitOf(s, 'mist');
    caster.skillId = 'hagemasu';
    caster.pos = { x: 80, y: 208 };
    const near = unitOf(s, 'roran');
    near.pos = { x: 140, y: 208 };
    const far = unitOf(s, 'gau');
    far.pos = { x: 600, y: 208 };
    const retired = unitOf(s, 'ines');
    retired.pos = { x: 100, y: 208 };
    retired.retired = true;
    const base = attackPower(near, s.time);
    expect(useSkill(s, caster.uid)).toBe(true);
    expect(attackPower(near, s.time)).toBe(base + 2);
    expect(attackPower(caster, s.time)).toBe(attackPower(caster, s.time + 100) + 2);
    expect(attackPower(far, s.time)).toBe(far.power + far.stagePower);
    expect(retired.cheerUntil).toBe(-1);
    expect(attackPower(near, s.time + 8)).toBe(base);
    expect(s.events).toContainEqual(expect.objectContaining({ type: 'skill', skillId: 'hagemasu' }));
  });

  it('重ねがけせず上書きする', () => {
    const s = fresh();
    const caster = unitOf(s, 'mist');
    caster.skillId = 'hagemasu';
    caster.cheerUntil = s.time + 1;
    caster.cheerPower = 9;
    useSkill(s, caster.uid);
    expect(caster.cheerPower).toBe(2);
    expect(caster.cheerUntil).toBe(s.time + 8);
  });
});

describe('結界', () => {
  it('結界は範囲の味方の魔法防御を上げ、時間で切れる', () => {
    const s = fresh();
    const caster = unitOf(s, 'mist');
    caster.skillId = 'kekkai';
    caster.pos = { x: 80, y: 208 };
    const near = unitOf(s, 'roran');
    near.pos = { x: 140, y: 208 };
    const far = unitOf(s, 'gau');
    far.pos = { x: 600, y: 208 };
    const retired = unitOf(s, 'ines');
    retired.pos = { x: 100, y: 208 };
    retired.retired = true;
    const base = effectiveResist(near, s.time);
    expect(useSkill(s, caster.uid)).toBe(true);
    expect(effectiveResist(near, s.time)).toBe(base + 6);
    expect(effectiveResist(caster, s.time)).toBe(effectiveResist(caster, s.time + 100) + 6);
    expect(effectiveResist(far, s.time)).toBe(far.resist);
    expect(retired.wardUntil).toBe(-1);
    expect(effectiveResist(near, s.time + 8)).toBe(base);
    expect(s.events).toContainEqual(expect.objectContaining({ type: 'skill', skillId: 'kekkai' }));
  });

  it('重ねがけせず上書きする', () => {
    const s = fresh();
    const caster = unitOf(s, 'mist');
    caster.skillId = 'kekkai';
    caster.wardUntil = s.time + 1;
    caster.wardResist = 99;
    useSkill(s, caster.uid);
    expect(caster.wardResist).toBe(6);
    expect(caster.wardUntil).toBe(s.time + 8);
  });
});

describe('急降下', () => {
  const WALL: StageDef = {
    ...(testRegistry().stages[0]!),
    mapRows: ['.....#....', '.....#....', '.....#....'],
  };

  it('行き先が壁の向こうでも移動し、半径 32 内の敵に 技の基本量 + 攻撃力のダメージ', () => {
    const s = fresh(WALL);
    const u = unitOf(s, 'roran');
    u.skillId = 'kyuukouka';
    u.flying = true;
    u.pos = { x: 16, y: 48 };
    const near = addEnemy(s, 140, 48, 30);
    const far = addEnemy(s, 280, 48, 30);
    expect(useSkill(s, u.uid, { x: 126, y: 48 })).toBe(true);
    expect(u.pos).toEqual({ x: 126, y: 48 });
    expect(near.hp).toBe(30 - (skillAmount(s.reg, 'kyuukouka', 'damage', 0, u.power)));
    expect(far.hp).toBe(30);
    expect(s.events).toContainEqual(expect.objectContaining({ type: 'skill', skillId: 'kyuukouka' }));
  });

  it('行き先がマップの外なら内側に寄せる', () => {
    const s = fresh(WALL);
    const u = unitOf(s, 'roran');
    u.skillId = 'kyuukouka';
    u.pos = { x: 16, y: 48 };
    u.pos = { x: 300, y: 40 };
    expect(useSkill(s, u.uid, { x: 330, y: -80 })).toBe(true);
    expect(u.pos.x).toBeGreaterThan(300);
    expect(u.pos.x).toBeLessThanOrEqual(304);
    expect(u.pos.y).toBe(16);
  });

  it('行き先なしなら使えない', () => {
    const s = fresh(WALL);
    const u = unitOf(s, 'roran');
    u.skillId = 'kyuukouka';
    expect(useSkill(s, u.uid)).toBe(false);
  });
});

describe('たたき割り', () => {
  it('射程 32 以内の一番近い敵 1 体に 技の基本量 + 攻撃力のダメージ', () => {
    const s = fresh();
    const axe = unitOf(s, 'roran');
    axe.skillId = 'tatakiwari';
    axe.pos = { x: 80, y: 208 };
    const near = addEnemy(s, 100, 208, 30);
    const other = addEnemy(s, 108, 208, 30);
    expect(useSkill(s, axe.uid)).toBe(true);
    expect(near.hp).toBe(30 - (skillAmount(s.reg, 'tatakiwari', 'damage', 0, axe.power)));
    expect(other.hp).toBe(30);
    expect(near.lastHitBy).toBe(axe.uid);
    expect(s.events).toContainEqual(expect.objectContaining({ type: 'skill', skillId: 'tatakiwari' }));
  });

  it('32 より遠い敵しかいなければ出さず、待ち時間も使わない', () => {
    const s = fresh();
    const axe = unitOf(s, 'roran');
    axe.skillId = 'tatakiwari';
    axe.pos = { x: 80, y: 208 };
    addEnemy(s, 120, 208, 30);
    expect(useSkill(s, axe.uid)).toBe(false);
    expect(axe.skillCooldownUntil).toBe(0);
  });
});

describe('技の量 = 技の基本量 + 使ったユニットの攻撃力（魔力）', () => {
  it('回復の量は 基本量 + round(魔力 × hpScale)、ダメージの量は 基本量 + 攻撃力（倍率を掛けない）', () => {
    const reg = testRegistry();
    const sc = reg.growth.hpScale;
    expect(skillAmount(reg, 'tatakiwari', 'damage', 0, 10)).toBe(skillParam(reg, 'tatakiwari', 'damage', 0) + 10);
    expect(skillAmount(reg, 'omajinai', 'heal', 0, 5)).toBe(skillParam(reg, 'omajinai', 'heal', 0) + Math.round(5 * sc));
    expect(skillAmount(reg, 'omajinai', 'heal', 0, 0)).toBe(skillParam(reg, 'omajinai', 'heal', 0));
  });

  it('おまじないの最大 HP に対する割合は倍率 1 のときと同じ（Lv1 のミストが Lv1 のロランに当てる）', () => {
    const reg = testRegistry();
    const one = { ...reg, growth: { ...reg.growth, hpScale: 1 } };
    const mist = reg.units.get('mist')!;
    const roran = reg.units.get('roran')!;
    const ratio = (r: typeof reg, base: number) =>
      (base + Math.round(statsForLevel(mist, 1, r.growth.hpScale).power * r.growth.hpScale)) / statsForLevel(roran, 1, r.growth.hpScale).maxHp;
    // 倍率 1 の基本量は hp-scale.test.ts の BASE_AT_HP_SCALE_1 の omajinai
    expect(ratio(reg, skillParam(reg, 'omajinai', 'heal', 0))).toBeCloseTo(ratio(one, 7), 1);
  });

  it('おまじないの回復量は heal + 使った人の攻撃力（魔力）', () => {
    const s = fresh();
    const mist = unitOf(s, 'mist');
    mist.power = 7;
    mist.pos = { x: 100, y: 16 };
    const roran = unitOf(s, 'roran');
    roran.pos = { x: 150, y: 16 };
    roran.hp = 1;
    roran.maxHp = 100000; // 回復量が最大 HP で頭打ちにならない大きさ
    useSkill(s, mist.uid);
    expect(roran.hp).toBe(1 + skillAmount(s.reg, 'omajinai', 'heal', 0, 7));
  });

  it('たたき割りのダメージは damage + 攻撃力（守備を引かない）', () => {
    const s = fresh();
    const axe = unitOf(s, 'roran');
    axe.skillId = 'tatakiwari';
    axe.power = 10;
    axe.pos = { x: 80, y: 208 };
    const foe = addEnemy(s, 100, 208, 100);
    foe.guard = 50;
    expect(useSkill(s, axe.uid)).toBe(true);
    expect(foe.hp).toBe(100 - skillAmount(s.reg, 'tatakiwari', 'damage', 0, 10));
  });

  it('はげます・村の加算（cheerPower・stagePower）は技の量に含めない', () => {
    const s = fresh();
    const axe = unitOf(s, 'roran');
    axe.skillId = 'tatakiwari';
    axe.power = 10;
    axe.cheerPower = 5;
    axe.cheerUntil = 999;
    axe.stagePower = 3;
    axe.pos = { x: 80, y: 208 };
    const foe = addEnemy(s, 100, 208, 100);
    useSkill(s, axe.uid);
    expect(foe.hp).toBe(100 - skillAmount(s.reg, 'tatakiwari', 'damage', 0, 10));
  });
});

describe('技の出来事の描画用の値（aim・affected）', () => {
  const skillEvent = (s: BattleState) => s.events.find((e) => e.type === 'skill') as Extract<BattleState['events'][number], { type: 'skill' }>;

  it('火の雨の skill 出来事は aim に指した所、affected に当てた敵の位置を持つ', () => {
    const s = fresh();
    const caster = unitOf(s, 'ines');
    caster.skillId = 'hinoame';
    addEnemy(s, 200, 208);
    addEnemy(s, 600, 208);
    const dest = { x: 210, y: 208 };
    useSkill(s, caster.uid, dest);
    const ev = skillEvent(s);
    expect(ev.aim).toEqual(dest);
    expect(ev.affected).toContainEqual({ x: 200, y: 208 });
    expect(ev.affected).not.toContainEqual({ x: 600, y: 208 });
  });

  it('突きの skill 出来事の aim は槍の先（長さ 80 の点）', () => {
    const s = fresh();
    const lancer = unitOf(s, 'roran');
    lancer.skillId = 'tsuki';
    lancer.pos = { x: 100, y: 100 };
    const e = addEnemy(s, 100, 60);
    lancer.engagedWith = e.uid;
    useSkill(s, lancer.uid);
    expect(skillEvent(s).aim).toEqual({ x: 100, y: 20 });
  });

  it('踏ん張るの skill 出来事は aim が null、affected が空', () => {
    const s = fresh();
    useSkill(s, unitOf(s, 'roran').uid);
    const ev = skillEvent(s);
    expect(ev.aim).toBeNull();
    expect(ev.affected).toEqual([]);
  });

  it('はげますの affected は範囲の仲間の位置（自分を含む）', () => {
    const s = fresh();
    const caster = unitOf(s, 'mist');
    caster.skillId = 'hagemasu';
    caster.pos = { x: 80, y: 208 };
    unitOf(s, 'roran').pos = { x: 140, y: 208 };
    unitOf(s, 'gau').pos = { x: 600, y: 208 };
    unitOf(s, 'ines').pos = { x: 900, y: 900 };
    useSkill(s, caster.uid);
    const affected = skillEvent(s).affected;
    expect(affected).toContainEqual({ x: 80, y: 208 });
    expect(affected).toContainEqual({ x: 140, y: 208 });
    expect(affected).not.toContainEqual({ x: 600, y: 208 });
  });
});

describe('limitReach', () => {
  it('上限より近ければそのまま', () => {
    expect(limitReach({ x: 0, y: 0 }, { x: 30, y: 40 }, 128)).toEqual({ x: 30, y: 40 });
  });
  it('上限より遠ければ、向きを保って上限の距離で止める', () => {
    const p = limitReach({ x: 0, y: 0 }, { x: 300, y: 400 }, 128);
    expect(p.x).toBeCloseTo(76.8, 6);
    expect(p.y).toBeCloseTo(102.4, 6);
  });
  it('自分の位置を指してもそのまま', () => {
    expect(limitReach({ x: 5, y: 5 }, { x: 5, y: 5 }, 128)).toEqual({ x: 5, y: 5 });
  });
});

describe('技の届く距離（maxCells）', () => {
  it('assets/skills.json の駆け抜ける・急降下の maxCells は 4', () => {
    const reg = testRegistry();
    expect(skillParam(reg, 'kakenukeru', 'maxCells', 0)).toBe(4);
    expect(skillParam(reg, 'kyuukouka', 'maxCells', 0)).toBe(4);
  });
  it('駆け抜けるは maxCells マスより遠くを指すと、その向きの maxCells × cell の所で止まる', () => {
    const s = fresh();
    const gau = unitOf(s, 'gau');
    gau.pos = { x: 80, y: 208 };
    expect(useSkill(s, gau.uid, { x: 80 + 8 * s.grid.cell, y: 208 })).toBe(true);
    const max = skillParam(s.reg, 'kakenukeru', 'maxCells', 0) * s.grid.cell;
    const moved = Math.hypot(gau.pos.x - 80, gau.pos.y - 208);
    expect(moved).toBeGreaterThan(max - 0.5);
    expect(moved).toBeLessThan(max + 0.5);
  });
  it('駆け抜けるは止めた所が壁なら出ない', () => {
    const reg = testRegistry();
    const rows = reg.stages[0]!.mapRows.map((r, i) => (i === 6 ? r.slice(0, 6) + '###' + r.slice(9) : r));
    const s = fresh({ ...reg.stages[0]!, mapRows: rows });
    const gau = unitOf(s, 'gau');
    gau.pos = { x: 80, y: 208 };
    expect(useSkill(s, gau.uid, { x: 80 + 8 * s.grid.cell, y: 208 })).toBe(false);
    expect(gau.pos).toEqual({ x: 80, y: 208 });
  });
  it('急降下は maxCells マスより遠くを指すと、その向きの maxCells × cell の所に降りる', () => {
    const s = fresh();
    const u = unitOf(s, 'roran');
    u.skillId = 'kyuukouka';
    u.flying = true;
    u.pos = { x: 16, y: 208 };
    expect(useSkill(s, u.uid, { x: 16 + 8 * s.grid.cell, y: 208 })).toBe(true);
    expect(u.pos.x - 16).toBeCloseTo(skillParam(s.reg, 'kyuukouka', 'maxCells', 0) * s.grid.cell, 6);
    expect(u.pos.y).toBe(208);
  });
});

describe('戦闘の開始から使えない時間（startCooldown）', () => {
  it('駆け抜ける・急降下は startCooldown 秒たつまで使えず、たつと使える', () => {
    const s = fresh(undefined, true);
    const gau = unitOf(s, 'gau');
    const start = skillParam(s.reg, 'kakenukeru', 'startCooldown', 0);
    expect(start).toBeGreaterThan(0);
    expect(skillParam(s.reg, 'kyuukouka', 'startCooldown', 0)).toBe(start);
    gau.pos = { x: 80, y: 208 };
    expect(canUseSkill(s, gau.uid)).toBe(false);
    expect(useSkill(s, gau.uid, { x: 120, y: 208 })).toBe(false);
    expect(gau.pos).toEqual({ x: 80, y: 208 });
    s.time = start;
    expect(canUseSkill(s, gau.uid)).toBe(true);
    expect(useSkill(s, gau.uid, { x: 120, y: 208 })).toBe(true);
  });
  it('startCooldown の無い技は、戦闘の開始からすぐ使える', () => {
    const s = fresh(undefined, true);
    const roran = unitOf(s, 'roran');
    expect(skillParam(s.reg, roran.skillId!, 'startCooldown', 0)).toBe(0);
    expect(canUseSkill(s, roran.uid)).toBe(true);
  });
});

describe('手当て', () => {
  it('範囲内の生きている味方全員（自分を含む）を skillAmount だけ回復し、最大 HP を超えない', () => {
    const s = fresh();
    const mist = unitOf(s, 'mist');
    mist.skillId = 'teate';
    mist.power = 7;
    mist.pos = { x: 100, y: 16 };
    const roran = unitOf(s, 'roran');
    const ines = unitOf(s, 'ines');
    const gau = unitOf(s, 'gau');
    roran.pos = { x: 130, y: 16 };
    ines.pos = { x: 70, y: 16 };
    gau.pos = { x: 100 + skillParam(s.reg, 'teate', 'range', 0) + 50, y: 16 }; // 範囲の外
    for (const u of [mist, roran, ines, gau]) u.maxHp = 100000;
    mist.hp = 1; roran.hp = 1; ines.hp = 99990; gau.hp = 1;
    const amount = skillAmount(s.reg, 'teate', 'heal', 0, 7);
    expect(useSkill(s, mist.uid)).toBe(true);
    expect(mist.hp).toBe(1 + amount);
    expect(roran.hp).toBe(1 + amount);
    expect(ines.hp).toBe(100000); // 最大 HP で止まる
    expect(gau.hp).toBe(1);
    expect(s.events.filter((e) => e.type === 'heal')).toHaveLength(3);
  });

  it('範囲内に HP の減った味方がいなければ出ない（false を返し、再使用の待ちも始まらない）', () => {
    const s = fresh();
    const mist = unitOf(s, 'mist');
    mist.skillId = 'teate';
    for (const u of s.units) if (u.side === 'player') { u.pos = { x: 100, y: 16 }; u.hp = u.maxHp; }
    expect(useSkill(s, mist.uid)).toBe(false);
    expect(mist.skillCooldownUntil).toBe(0);
  });

  it('倒れた味方は回復しない', () => {
    const s = fresh();
    const mist = unitOf(s, 'mist');
    mist.skillId = 'teate';
    for (const u of s.units) if (u.side === 'player') { u.pos = { x: 100, y: 16 }; u.hp = u.maxHp; }
    const roran = unitOf(s, 'roran');
    roran.hp = 0; roran.retired = true;
    expect(useSkill(s, mist.uid)).toBe(false);
    expect(roran.hp).toBe(0);
  });
});
