import { describe, expect, it } from 'vitest';
import { validateBondsFile, validateGrowthFile, validateLinesFile, validateSkillsFile } from './schema/data-files';
import { validateStageDef } from './schema/stage';
import { VISITOR_SPEAKER, readTalk } from './schema/stage-events';
import { makeCtx } from './schema/validate';
import { validateEnemyDef, validateNpcDef, validateUnitDef } from './schema/units';

const VALID_UNIT = {
  id: 'roran', name: 'ロラン', role: 'たて',
  combat: true,
  maxHp: 30, power: 6, guard: 5, resist: 2,
  attack: 'melee', range: 24,
  attackInterval: 1.6, speed: 60,
  skillId: 'funbaru',
  color: '#4a80c8',
  growth: { maxHp: 1, power: 0.34, guard: 0, resist: 0, speed: 0 },
};

const VALID_ENEMY = {
  ...VALID_UNIT,
  id: 'garum', name: 'ガルム', role: 'てき',
  skillId: null,
  xpReward: 8, bowDamageCap: null, fleeAtHpRatio: 0.3,
};

describe('growth（能力ごとの伸び）', () => {
  it('growth を読む（小数可）', () => {
    const r = validateUnitDef('units/roran.json', VALID_UNIT);
    expect(r.ok && r.value.growth).toEqual({ maxHp: 1, power: 0.34, guard: 0, resist: 0, speed: 0 });
  });

  it('growth が無い仲間は読み込みで弾く', () => {
    const { growth: _drop, ...missing } = VALID_UNIT;
    const r = validateUnitDef('units/roran.json', missing);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'growth')).toBe(true);
  });

  it('growth の値が負なら弾く', () => {
    const r = validateUnitDef('units/roran.json', { ...VALID_UNIT, growth: { ...VALID_UNIT.growth, guard: -1 } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'growth.guard')).toBe(true);
  });

  it('growth の値が数でなければ弾く', () => {
    const r = validateUnitDef('units/roran.json', { ...VALID_UNIT, growth: { ...VALID_UNIT.growth, power: 'x' } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'growth.power')).toBe(true);
  });

  it('growth の能力が 1 つ欠けても弾く', () => {
    const { speed: _drop, ...rest } = VALID_UNIT.growth;
    const r = validateUnitDef('units/roran.json', { ...VALID_UNIT, growth: rest });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'growth.speed')).toBe(true);
  });

  it('敵の定義にも growth が要る', () => {
    const { growth: _drop, ...missing } = VALID_ENEMY;
    const r = validateEnemyDef('enemies/x.json', missing);
    expect(r.ok).toBe(false);
  });
});

describe('validateUnitDef', () => {
  it('正しい定義を受け入れる', () => {
    const r = validateUnitDef('units/roran.json', VALID_UNIT);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.id).toBe('roran');
  });

  it('resist を読む', () => {
    const r = validateUnitDef('units/roran.json', VALID_UNIT);
    expect(r.ok && r.value.resist).toBe(2);
  });

  it('resist が無い・負の値ならエラー', () => {
    const { resist: _drop, ...missing } = VALID_UNIT;
    expect(validateUnitDef('units/roran.json', missing).ok).toBe(false);
    expect(validateUnitDef('units/roran.json', { ...VALID_UNIT, resist: -1 }).ok).toBe(false);
  });

  it('ignoresGuard は省略すれば false、書けば読む', () => {
    const a = validateUnitDef('units/roran.json', VALID_UNIT);
    expect(a.ok && a.value.ignoresGuard).toBe(false);
    const b = validateUnitDef('units/roran.json', { ...VALID_UNIT, ignoresGuard: true });
    expect(b.ok && b.value.ignoresGuard).toBe(true);
  });

  it('ignoresGuard が真偽値でなければエラー', () => {
    expect(validateUnitDef('units/roran.json', { ...VALID_UNIT, ignoresGuard: 'yes' }).ok).toBe(false);
  });

  it('skillId は null を許す', () => {
    const r = validateUnitDef('units/npc.json', { ...VALID_UNIT, skillId: null });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.skillId).toBeNull();
  });

  it('欠けたフィールドを、ファイル名とフィールド名と理由つきで弾く', () => {
    const { maxHp: _drop, ...missing } = VALID_UNIT;
    const r = validateUnitDef('units/roran.json', missing);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toContainEqual({
        file: 'units/roran.json', path: 'maxHp', reason: 'かずが ひつよう',
      });
    }
  });

  it('負の maxHp を弾く', () => {
    const r = validateUnitDef('units/roran.json', { ...VALID_UNIT, maxHp: -1 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('maxHp');
  });

  it('未知の attack を弾き、許される値を理由に含める', () => {
    const r = validateUnitDef('units/roran.json', { ...VALID_UNIT, attack: 'fire' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.reason).toContain('melee');
  });

  it('attack に magic を かける', () => {
    const r = validateUnitDef('units/roran.json', { ...VALID_UNIT, attack: 'magic' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.attack).toBe('magic');
  });

  it('エラーは1つ目で打ち切らず、すべて集める', () => {
    const r = validateUnitDef('units/bad.json', { ...VALID_UNIT, maxHp: 'x', power: 'y' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.path).sort()).toEqual(['maxHp', 'power']);
  });

  it('オブジェクトでない入力を弾く', () => {
    const r = validateUnitDef('units/bad.json', [1, 2, 3]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('');
  });

  it('sprites を しょうりゃくすると すべて null に なる', () => {
    const r = validateUnitDef('assets/units/roran.json', VALID_UNIT);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.sprites).toEqual({ role: null, face: null, faceSmall: null, map: null });
  });

  it('sprites に ファイルめいを かける', () => {
    const r = validateUnitDef('assets/units/roran.json', {
      ...VALID_UNIT, sprites: { role: 'tate.png', face: 'roran-face.png', faceSmall: null, map: null },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.sprites).toEqual({ role: 'tate.png', face: 'roran-face.png', faceSmall: null, map: null });
  });

  it('sprites の あたいが もじれつでも null でも ないと エラー', () => {
    const r = validateUnitDef('assets/units/roran.json', { ...VALID_UNIT, sprites: { role: 3 } });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors[0]?.path).toBe('sprites.role');
  });
});

const SHEET = {
  sheet: 'roran-map.png', frame: 32,
  idle: { frames: 2, fps: 4 },
  walk: { frames: 4, fps: 8 },
  attack: { frames: 3, fps: 12 },
};

describe('sprites.map の シート', () => {
  it('シートを かくと そのまま よめる', () => {
    const r = validateUnitDef('assets/units/roran.json', { ...VALID_UNIT, sprites: { map: SHEET } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.sprites.map).toEqual(SHEET);
  });

  it('null なら null の まま', () => {
    const r = validateUnitDef('assets/units/roran.json', { ...VALID_UNIT, sprites: { map: null } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.sprites.map).toBe(null);
  });

  it('もじれつは うけつけない', () => {
    const r = validateUnitDef('assets/units/roran.json', { ...VALID_UNIT, sprites: { map: 'roran.png' } });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors[0]?.path).toBe('sprites.map');
  });

  it('frames が 0 なら エラー', () => {
    const r = validateUnitDef('assets/units/roran.json', {
      ...VALID_UNIT, sprites: { map: { ...SHEET, walk: { frames: 0, fps: 8 } } },
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.some((e) => e.path === 'sprites.map.walk.frames')).toBe(true);
  });

  it('frame が かけていると エラー', () => {
    const { frame, ...noFrame } = SHEET;
    const r = validateUnitDef('assets/units/roran.json', { ...VALID_UNIT, sprites: { map: noFrame } });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.some((e) => e.path === 'sprites.map.frame')).toBe(true);
  });
});

describe('validateEnemyDef', () => {
  it('正しい定義を受け入れる', () => {
    const r = validateEnemyDef('enemies/garum.json', VALID_ENEMY);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.fleeAtHpRatio).toBe(0.3);
  });

  it('bowDamageCap と fleeAtHpRatio は null を許す', () => {
    const r = validateEnemyDef('enemies/x.json', {
      ...VALID_ENEMY, bowDamageCap: null, fleeAtHpRatio: null,
    });
    expect(r.ok).toBe(true);
  });

  it('fleeAtHpRatio が 1 を超えたら弾く', () => {
    const r = validateEnemyDef('enemies/x.json', { ...VALID_ENEMY, fleeAtHpRatio: 1.5 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('fleeAtHpRatio');
  });

  it('kind を書いた敵の定義は kind を持つ', () => {
    const r = validateEnemyDef('enemies/x.json', { ...VALID_ENEMY, kind: 'narazumono' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.kind).toBe('narazumono');
  });

  it('kind を省略した敵の定義は kind が undefined', () => {
    const r = validateEnemyDef('enemies/x.json', VALID_ENEMY);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.kind).toBeUndefined();
  });

  it('空の kind は検証エラー', () => {
    const r = validateEnemyDef('enemies/x.json', { ...VALID_ENEMY, kind: '' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('kind');
  });

  it('xpReward が欠けたら弾く', () => {
    const { xpReward: _drop, ...missing } = VALID_ENEMY;
    const r = validateEnemyDef('enemies/x.json', missing);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('xpReward');
  });
});

describe('validateSkillsFile', () => {
  it('id と label と params を読む', () => {
    const r = validateSkillsFile('skills.json', [
      { id: 'funbaru', label: 'ふんばる', chips: [{ icon: 'clock' }], params: { duration: 5 } },
      { id: 'neraiuchi', label: 'ねらいうち', chips: [{ icon: 'clock' }], params: {} },
    ]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value[0]?.params.duration).toBe(5);
  });

  it('chips が無い技は弾く', () => {
    const r = validateSkillsFile('skills.json', [{ id: 'a', label: 'A', params: { cooldown: 1 } }]);
    expect(r.ok).toBe(false);
  });

  it('記号の {名前} が params に無ければ弾く', () => {
    const r = validateSkillsFile('skills.json', [
      { id: 'a', label: 'A', chips: [{ icon: 'sword', text: '{damage}' }], params: { cooldown: 1 } },
    ]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('[0].chips[0].text');
  });

  it('params のキーにハイフンがあっても、記号で使える', () => {
    const r = validateSkillsFile('skills.json', [
      { id: 'a', label: 'A', chips: [{ icon: 'sword', text: '{damage-rate}' }], params: { 'damage-rate': 7, cooldown: 1 } },
    ]);
    expect(r.ok).toBe(true);
  });

  it('アイコンの名前に無い絵は弾く。クラスの絵（role:）は通す', () => {
    const one = (icon: string) => validateSkillsFile('skills.json', [{ id: 'a', label: 'A', chips: [{ icon }], params: {} }]);
    expect(one('role:bow').ok).toBe(true);
    const r = one('naiyo');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('[0].chips[0].icon');
  });

  it('継承プロパティ名（toString など）は params に無いキーとして弾く', () => {
    const r = validateSkillsFile('skills.json', [
      { id: 'a', label: 'A', chips: [{ icon: 'sword', text: '{toString}' }], params: { cooldown: 1 } },
    ]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('[0].chips[0].text');
  });

  it('params の値が数でなければ、その キーを path に含めて弾く', () => {
    const r = validateSkillsFile('skills.json', [
      { id: 'funbaru', label: 'ふんばる', chips: [{ icon: 'clock' }], params: { duration: 'ごびょう' } },
    ]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('[0].params.duration');
  });

  it('id が重複したら弾く', () => {
    const r = validateSkillsFile('skills.json', [
      { id: 'funbaru', label: 'ふんばる', chips: [{ icon: 'clock' }], params: {} },
      { id: 'funbaru', label: 'べつ', chips: [{ icon: 'clock' }], params: {} },
    ]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.reason).toContain('じゅうふく');
  });

  it('はいれつでなければ弾く', () => {
    const r = validateSkillsFile('skills.json', { funbaru: {} });
    expect(r.ok).toBe(false);
  });
});

describe('validateBondsFile', () => {
  it('正しい絆を受け入れる', () => {
    const r = validateBondsFile('bonds.json', [{ a: 'roran', b: 'ines', bonus: 2 }]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value[0]?.bonus).toBe(2);
  });

  it('bonus が 0 以下なら弾く', () => {
    const r = validateBondsFile('bonds.json', [{ a: 'roran', b: 'ines', bonus: 0 }]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('[0].bonus');
  });

  it('自分自身との絆を弾く', () => {
    const r = validateBondsFile('bonds.json', [{ a: 'roran', b: 'roran', bonus: 2 }]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.reason).toContain('じぶん');
  });
});

describe('validateLinesFile', () => {
  it('もじれつの じしょを 受け入れる', () => {
    const r = validateLinesFile('lines/common.json', { 'skill:roran': 'ここは とおさない！' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value['skill:roran']).toBe('ここは とおさない！');
  });

  it('あたいが もじれつでなければ、その キーを path にして弾く', () => {
    const r = validateLinesFile('lines/common.json', { 'skill:roran': 42 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('skill:roran');
  });
});

const VALID_STAGE = {
  id: 'stage1',
  order: 10,
  name: 'はじまりの しま',
  cell: 32,
  mapRows: ['####', '#..#', '#..#', '####'],
  placement: { minY: 64, starts: [{ x: 48, y: 80 }] },
  roster: ['roran', 'ines'],
  enemyLevel: 1,
  expectedLevel: 1,
  parTimes: { gold: 10, silver: 20, bronze: 30 },
  enemies: [{ defId: 'narazumono', pos: { x: 80, y: 48 }, ai: { kind: 'aggressive' } }],
  victory: { type: 'reach', pos: { x: 80, y: 80 }, radius: 24, by: 'any' },
  defeat: [{ type: 'unitLost', defIds: ['roran'] }],
};

describe('validateStageDef: enemyLevel', () => {
  it('enemyLevel を読む', () => {
    const r = validateStageDef('stages/stage1.json', { ...VALID_STAGE, enemyLevel: 5 });
    expect(r.ok && r.value.enemyLevel).toBe(5);
  });
  it('enemyLevel が無いステージは読み込みで弾く', () => {
    const { enemyLevel: _drop, ...missing } = VALID_STAGE;
    const r = validateStageDef('stages/stage1.json', missing);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'enemyLevel')).toBe(true);
  });
  it('enemyLevel が 0・小数・文字なら弾く', () => {
    for (const bad of [0, 1.5, -1, '3']) {
      const r = validateStageDef('stages/stage1.json', { ...VALID_STAGE, enemyLevel: bad });
      expect(r.ok).toBe(false);
    }
  });
});

describe('validateStageDef: expectedLevel', () => {
  it('expectedLevel を読む', () => {
    const r = validateStageDef('stages/stage1.json', { ...VALID_STAGE, expectedLevel: 5 });
    expect(r.ok && r.value.expectedLevel).toBe(5);
  });
  it('expectedLevel が無いステージは読み込みで弾く', () => {
    const { expectedLevel: _drop, ...missing } = VALID_STAGE;
    const r = validateStageDef('stages/stage1.json', missing);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'expectedLevel')).toBe(true);
  });
  it('expectedLevel が 0・小数・文字なら弾く', () => {
    for (const bad of [0, 1.5, -1, '3']) {
      const r = validateStageDef('stages/stage1.json', { ...VALID_STAGE, expectedLevel: bad });
      expect(r.ok).toBe(false);
    }
  });
});

describe('validateStageDef', () => {
  it('正しいステージを受け入れる', () => {
    const r = validateStageDef('stages/stage1.json', VALID_STAGE);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.roster).toEqual(['roran', 'ines']);
  });

  it('intro は省略できる', () => {
    const r = validateStageDef('stages/stage1.json', VALID_STAGE);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.intro).toBeUndefined();
  });

  it('cell が 32 以外なら弾く（足元の箱の四隅だけで調べる判定は、箱より大きいマスが前提）', () => {
    for (const cell of [8, 16, 64]) {
      const r = validateStageDef('stages/x.json', { ...VALID_STAGE, cell });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.map((e) => e.path)).toContain('cell');
    }
  });

  it('mapRows の行の長さが そろっていなければ弾く', () => {
    const r = validateStageDef('stages/x.json', { ...VALID_STAGE, mapRows: ['####', '#..'] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('mapRows[1]');
  });

  it('mapRows に . と # 以外の文字があれば弾く', () => {
    const r = validateStageDef('stages/x.json', { ...VALID_STAGE, mapRows: ['####', '#x.#', '#..#', '####'] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.reason).toContain('#');
  });

  it('roster が からなら弾く', () => {
    const r = validateStageDef('stages/x.json', { ...VALID_STAGE, roster: [] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('roster');
  });

  it('placement.starts が からなら弾く', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, placement: { minY: 0, starts: [] },
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('placement.starts');
  });

  it('order が ないと 弾く', () => {
    const { order: _drop, ...missing } = VALID_STAGE;
    const r = validateStageDef('stages/x.json', missing);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toContainEqual({
        file: 'stages/x.json', path: 'order', reason: 'かずが ひつよう',
      });
    }
  });

  it('order は せいすうでないと 弾く', () => {
    const r = validateStageDef('stages/x.json', { ...VALID_STAGE, order: 1.5 });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toContainEqual({
        file: 'stages/x.json', path: 'order', reason: 'せいすうが ひつよう',
      });
    }
  });

  it('未知の ai.kind を弾く', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE,
      enemies: [{ defId: 'x', pos: { x: 48, y: 48 }, ai: { kind: 'ambush' } }],
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('enemies[0].ai.kind');
  });

  it('placement.starts が かべの なかなら弾く', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE,
      placement: { minY: 0, starts: [{ x: 0, y: 0 }] },
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('placement.starts[0]');
  });

  it('enemies の pos が マップの そとなら弾く', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE,
      enemies: [{ defId: 'x', pos: { x: 999, y: 999 }, ai: { kind: 'aggressive' } }],
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('enemies[0].pos');
  });

  it('guard の post が かべの なかなら弾く', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE,
      enemies: [{
        defId: 'x', pos: { x: 48, y: 48 },
        ai: { kind: 'guard', post: { x: 0, y: 0 }, leash: 120, sightRange: 100 },
      }],
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('enemies[0].ai.post');
  });

  it('sentry には sightRange が いる', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE,
      enemies: [{ defId: 'x', pos: { x: 48, y: 48 }, ai: { kind: 'sentry' } }],
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('enemies[0].ai.sightRange');
  });

  it('guard の post と leash を読む', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE,
      enemies: [{
        defId: 'x', pos: { x: 48, y: 48 },
        ai: { kind: 'guard', post: { x: 64, y: 64 }, leash: 120, sightRange: 100 },
      }],
    });
    expect(r.ok).toBe(true);
    if (r.ok && r.value.enemies[0]?.ai.kind === 'guard') {
      expect(r.value.enemies[0].ai.leash).toBe(120);
    }
  });

  it('aggressive は sightRange を持たない', () => {
    const r = validateStageDef('stages/x.json', VALID_STAGE);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.enemies[0]?.ai).toEqual({ kind: 'aggressive' });
  });

  it('未知の victory.type を弾く', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, victory: { type: 'escort' },
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('victory.type');
  });

  it('victory: survive を読む', () => {
    const r = validateStageDef('stages/x.json', { ...VALID_STAGE, victory: { type: 'survive', seconds: 240 } });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.victory).toEqual({ type: 'survive', seconds: 240 });
  });

  it('victory: survive の seconds が無い・1 未満ならエラー', () => {
    for (const victory of [{ type: 'survive' }, { type: 'survive', seconds: 0.5 }]) {
      const r = validateStageDef('stages/x.json', { ...VALID_STAGE, victory });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.some((e) => e.path === 'victory.seconds')).toBe(true);
    }
  });

  it('victory: annihilate を読む', () => {
    const r = validateStageDef('stages/x.json', { ...VALID_STAGE, victory: { type: 'annihilate' } });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.victory).toEqual({ type: 'annihilate' });
  });

  it('defeat が からなら弾く（敗北しないステージは作れない）', () => {
    const r = validateStageDef('stages/x.json', { ...VALID_STAGE, defeat: [] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('defeat');
  });

  it('allPlayerUnitsLost は追加のフィールドを要らない', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, defeat: [{ type: 'allPlayerUnitsLost' }],
    });
    expect(r.ok).toBe(true);
  });

  it('intro があれば speaker と lineId を読む', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, intro: [{ speaker: 'roran', lineId: 'stage:stage1:roran' }],
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.intro?.[0]?.speaker).toBe('roran');
  });

  it('intro の speaker は はぶける（地の文）', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, intro: [{ text: 'みちの さきに、けむりが みえる。' }],
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.intro![0]).toEqual({ speaker: null, text: 'みちの さきに、けむりが みえる。', lineId: null });
  });

  it('intro の speaker は あきらかに null と かいても 地の文', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, intro: [{ speaker: null, text: 'みちの さきに、けむりが みえる。' }],
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.intro![0]).toEqual({ speaker: null, text: 'みちの さきに、けむりが みえる。', lineId: null });
  });

  it('intro に text を ちょくせつ かける', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, intro: [{ speaker: 'roran', text: 'いくよ' }],
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.intro![0]!.text).toBe('いくよ');
  });

  it('intro の text と lineId を りょうほう かくと 弾く', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, intro: [{ speaker: 'roran', text: 'いくよ', lineId: 'a' }],
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toContainEqual({
        file: 'stages/x.json', path: 'intro[0]',
        reason: 'text と lineId は どちらか いっぽうだけ',
      });
    }
  });

  it('intro に text も lineId も ないと 弾く', () => {
    const r = validateStageDef('stages/x.json', { ...VALID_STAGE, intro: [{ speaker: 'roran' }] });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toContainEqual({
        file: 'stages/x.json', path: 'intro[0]',
        reason: 'text か lineId の どちらかが ひつよう',
      });
    }
  });

  it('outro を かける', () => {
    const r = validateStageDef('assets/stages/stage1.json', { ...VALID_STAGE, outro: [{ text: 'おわり' }] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.outro).toEqual([{ speaker: null, text: 'おわり', lineId: null }]);
  });

  it('outro でも text と lineId の りょうほうは かけない', () => {
    const r = validateStageDef('assets/stages/stage1.json', {
      ...VALID_STAGE, outro: [{ text: 'あ', lineId: 'い' }],
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.some((e) => e.path === 'outro[0]')).toBe(true);
  });
});

describe('validateStageDef: legend', () => {
  const LEGEND = {
    '.': { terrain: 'plain', walkable: true },
    T: { terrain: 'tree', walkable: false },
  };

  it('legend の キーで mapRows を書ける', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, mapRows: ['TTTT', 'T..T', 'T..T', 'TTTT'], legend: LEGEND,
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.legend?.T).toEqual({ terrain: 'tree', walkable: false });
  });

  it('legend を 省略すると legend は undefined で、. と # で書ける', () => {
    const r = validateStageDef('stages/x.json', VALID_STAGE);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.legend).toBeUndefined();
  });

  it('知らない terrain は エラー', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, legend: { '.': { terrain: 'tile-plain.png', walkable: true }, '#': { terrain: null, walkable: false } },
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('legend...terrain');
  });

  it('terrain は null でもよい', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, legend: { '.': { terrain: null, walkable: true }, '#': { terrain: null, walkable: false } },
    });
    expect(r.ok).toBe(true);
  });

  it('legend が あるとき、legend に ない もじは弾く', () => {
    const r = validateStageDef('stages/x.json', { ...VALID_STAGE, legend: LEGEND }); // mapRows は # を使っている
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('mapRows[0]');
  });

  it('walkable: false の マスに 敵が いれば弾く', () => {
    // 敵は (80,48) = 2列目・1行目
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, mapRows: ['....', '..T.', '....', '....'], legend: LEGEND,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('enemies[0].pos');
  });

  it('敵の足元の箱が 通れない マスに かかれば弾く', () => {
    // VALID_STAGE の敵を (92,48) に。マス (2,1) は歩けるが、箱の右端 98 が右隣の '#'（x:96-）にかかる
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE,
      enemies: [{ defId: 'narazumono', pos: { x: 92, y: 48 }, ai: { kind: 'aggressive' } }],
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors[0]?.path).toBe('enemies[0].pos');
      expect(r.errors[0]?.reason).toBe('足元が 通れない マスに かかる');
    }
  });

  it('キーが 2もじ いじょうなら弾く', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, legend: { ...LEGEND, TT: { terrain: null, walkable: false } },
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('legend.TT');
  });

  it('えもじの ように row[x] で 1もじとして とりだせない キーは弾く', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, legend: { ...LEGEND, '😀': { terrain: null, walkable: false } },
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('legend.😀');
  });

  it('walkable が 真偽値で なければ弾く', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, legend: { ...LEGEND, T: { terrain: 'tree', walkable: 'no' } },
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('legend.T.walkable');
  });

  it('speed を 書けば legend に はいる', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE,
      mapRows: ['FFFF', 'F..F', 'F..F', 'FFFF'],
      legend: { ...LEGEND, F: { terrain: 'forest', walkable: true, speed: 0.5 } },
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.legend?.F).toEqual({ terrain: 'forest', walkable: true, speed: 0.5 });
  });

  it('speed を 省略すると speed は はいらない', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, mapRows: ['TTTT', 'T..T', 'T..T', 'TTTT'], legend: LEGEND,
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.legend?.['.']).not.toHaveProperty('speed');
  });

  it('speed は 1 ちょうどでも よい', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE,
      mapRows: ['TTTT', 'T..T', 'T..T', 'TTTT'],
      legend: { ...LEGEND, '.': { terrain: null, walkable: true, speed: 1 } },
    });
    expect(r.ok).toBe(true);
  });

  it('speed は 下限の 0.1 ちょうどでも よい', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE,
      mapRows: ['TTTT', 'T..T', 'T..T', 'TTTT'],
      legend: { ...LEGEND, '.': { terrain: null, walkable: true, speed: 0.1 } },
    });
    expect(r.ok).toBe(true);
  });

  it.each([
    ['0', 0, '0.1 いじょうが ひつよう'],
    ['マイナス', -0.5, '0.1 いじょうが ひつよう'],
    ['下限の 0.1 より 小さい', 0.05, '0.1 いじょうが ひつよう'],
    ['1 より 大きい', 1.5, '1 いかが ひつよう'],
    ['かずで ない', 'slow', 'かずが ひつよう'],
  ])('speed が %s なら弾く', (_label, speed, reason) => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE,
      mapRows: ['TTTT', 'T..T', 'T..T', 'TTTT'],
      legend: { ...LEGEND, '.': { terrain: null, walkable: true, speed } },
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors[0]?.path).toBe('legend...speed');
      expect(r.errors[0]?.reason).toBe(reason);
    }
  });

  it('walkable: false の こうもくに speed が あれば弾く', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE,
      mapRows: ['TTTT', 'T..T', 'T..T', 'TTTT'],
      legend: { ...LEGEND, T: { terrain: 'tree', walkable: false, speed: 0.5 } },
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors[0]?.path).toBe('legend.T.speed');
      expect(r.errors[0]?.reason).toBe('とおれない マスには かけない');
    }
  });
});

/** 検証を通る最小のステージ。引数で1フィールドだけ差し替える */
function stageRaw(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 't', order: 10, name: 'T', cell: 32,
    mapRows: ['###', '#.#', '#.#', '###'],
    placement: { minY: 64, starts: [{ x: 48, y: 80 }] },
    roster: ['roran'],
    enemyLevel: 1,
    expectedLevel: 1,
    parTimes: { gold: 10, silver: 20, bronze: 30 },
    enemies: [],
    victory: { type: 'reach', pos: { x: 48, y: 48 }, radius: 10, by: 'any' },
    defeat: [{ type: 'allPlayerUnitsLost' }],
    ...over,
  };
}

describe('validateStageDef: waves', () => {
  const enemy = (x: number, y: number) => ({ defId: 'narazumono', pos: { x, y } });

  it('書かなければ空配列', () => {
    const r = validateStageDef('assets/stages/t.json', stageRaw());
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.waves).toEqual([]);
  });

  it('読める', () => {
    const raw = stageRaw({ waves: [{ at: 20, enemies: [enemy(48, 48)] }] });
    const r = validateStageDef('assets/stages/t.json', raw);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.waves).toEqual([{ at: 20, enemies: [enemy(48, 48)] }]);
  });

  it('at が前の波と同じ秒ならエラー（パスは waves[1].at）', () => {
    const raw = stageRaw({ waves: [{ at: 20, enemies: [enemy(48, 48)] }, { at: 20, enemies: [enemy(48, 48)] }] });
    const r = validateStageDef('assets/stages/t.json', raw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'waves[1].at')).toBe(true);
  });

  it('at が前の波より小さいとエラー', () => {
    const raw = stageRaw({ waves: [{ at: 20, enemies: [enemy(48, 48)] }, { at: 10, enemies: [enemy(48, 48)] }] });
    expect(validateStageDef('assets/stages/t.json', raw).ok).toBe(false);
  });

  it('前の要素が読めなくても、昇順の検査は添字がずれない（waves[2].at を報告する）', () => {
    const raw = stageRaw({ waves: ['bad', { at: 20, enemies: [enemy(48, 48)] }, { at: 10, enemies: [enemy(48, 48)] }] });
    const r = validateStageDef('assets/stages/t.json', raw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'waves[2].at')).toBe(true);
  });

  it('victory: annihilate で最初の敵も波も無いステージは弾く', () => {
    const raw = stageRaw({ enemies: [], waves: [], victory: { type: 'annihilate' } });
    const r = validateStageDef('assets/stages/t.json', raw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'victory')).toBe(true);
  });

  it('enemies が空だとエラー', () => {
    const raw = stageRaw({ waves: [{ at: 20, enemies: [] }] });
    expect(validateStageDef('assets/stages/t.json', raw).ok).toBe(false);
  });

  it('歩けないマスはエラー', () => {
    const raw = stageRaw({ waves: [{ at: 20, enemies: [enemy(0, 0)] }] });
    const r = validateStageDef('assets/stages/t.json', raw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'waves[0].enemies[0].pos')).toBe(true);
  });

  it('配置の線（placement.minY）より下でもエラーにしない', () => {
    const raw = stageRaw({ waves: [{ at: 20, enemies: [enemy(48, 80)] }] });
    expect(validateStageDef('assets/stages/t.json', raw).ok).toBe(true);
  });

  it('spawners が書かれていたらエラー', () => {
    const raw = stageRaw({
      spawners: [{ defId: 'narazumono', pos: { x: 48, y: 48 }, firstAfter: 5, every: 10, total: 2 }],
    });
    const r = validateStageDef('assets/stages/t.json', raw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'spawners' && e.reason.includes('waves に 書きかえる'))).toBe(true);
  });
});

describe('validateStageDef: placement', () => {
  it('minY と starts を読む', () => {
    const r = validateStageDef('assets/stages/t.json', stageRaw());
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.placement).toEqual({ minY: 64, starts: [{ x: 48, y: 80 }] });
  });

  it('starts が minY より上だとエラー', () => {
    const raw = stageRaw({ placement: { minY: 48, starts: [{ x: 48, y: 32 }] } });
    const r = validateStageDef('assets/stages/t.json', raw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'placement.starts[0]')).toBe(true);
  });

  it('starts が空だとエラー', () => {
    const r = validateStageDef('assets/stages/t.json', stageRaw({ placement: { minY: 32, starts: [] } }));
    expect(r.ok).toBe(false);
  });

  it('placement が無いとエラー', () => {
    const raw = stageRaw();
    delete (raw as Record<string, unknown>).placement;
    expect(validateStageDef('assets/stages/t.json', raw).ok).toBe(false);
  });
});

describe('validateStageDef: 敵は配置範囲より上', () => {
  it('敵が minY より下だとエラー', () => {
    const raw = stageRaw({
      enemies: [{ defId: 'narazumono', pos: { x: 48, y: 80 }, ai: { kind: 'aggressive' } }],
    });
    const r = validateStageDef('assets/stages/t.json', raw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'enemies[0].pos')).toBe(true);
  });

  it('敵が minY ちょうどでもエラー（線上は配置できる側）', () => {
    const raw = stageRaw({
      enemies: [{ defId: 'narazumono', pos: { x: 48, y: 64 }, ai: { kind: 'aggressive' } }],
    });
    expect(validateStageDef('assets/stages/t.json', raw).ok).toBe(false);
  });

  it('敵が minY より上なら通る', () => {
    const raw = stageRaw({
      enemies: [{ defId: 'narazumono', pos: { x: 48, y: 48 }, ai: { kind: 'aggressive' } }],
    });
    expect(validateStageDef('assets/stages/t.json', raw).ok).toBe(true);
  });

  it('placement 自体が無いときは、敵の位置では弾かない', () => {
    const raw = stageRaw({
      enemies: [{ defId: 'narazumono', pos: { x: 48, y: 80 }, ai: { kind: 'aggressive' } }],
    });
    delete (raw as Record<string, unknown>).placement;
    const r = validateStageDef('assets/stages/t.json', raw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.every((e) => !e.path.startsWith('enemies['))).toBe(true);
  });

  it('placement.minY が欠けているときは、敵の位置では弾かない（フォールバック0による誤検出を防ぐ）', () => {
    const raw = stageRaw({
      placement: { starts: [{ x: 48, y: 80 }] },
      enemies: [{ defId: 'narazumono', pos: { x: 48, y: 48 }, ai: { kind: 'aggressive' } }],
    });
    const r = validateStageDef('assets/stages/t.json', raw);
    expect(r.ok).toBe(false); // minY 自体が無いのでステージとしては不正
    if (!r.ok) expect(r.errors.every((e) => !e.path.startsWith('enemies['))).toBe(true);
  });

  it('placement.minY が数値でないときは、敵の位置では弾かない', () => {
    const raw = stageRaw({
      placement: { minY: 'abc', starts: [{ x: 48, y: 80 }] },
      enemies: [{ defId: 'narazumono', pos: { x: 48, y: 48 }, ai: { kind: 'aggressive' } }],
    });
    const r = validateStageDef('assets/stages/t.json', raw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.every((e) => !e.path.startsWith('enemies['))).toBe(true);
  });

  it('placement.minY が範囲外のときは、敵の位置では弾かない', () => {
    const raw = stageRaw({
      placement: { minY: 200, starts: [{ x: 48, y: 80 }] },
      enemies: [{ defId: 'narazumono', pos: { x: 48, y: 48 }, ai: { kind: 'aggressive' } }],
    });
    const r = validateStageDef('assets/stages/t.json', raw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.every((e) => !e.path.startsWith('enemies['))).toBe(true);
  });
});

describe('validateGrowthFile', () => {
  const raw = () => ({
    maxLevel: 30, xpPerLevel: 12, enemyLevelXp: 2,
    hitXp: 1, damagedXp: 1, healXp: 1, assistRatio: 0.5, clearXp: 10, hpScale: 1,
  });

  it('hpScale が無いとエラー', () => {
    const o: Record<string, unknown> = raw();
    delete o.hpScale;
    const r = validateGrowthFile('assets/growth.json', o);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'hpScale')).toBe(true);
  });

  it('hpScale が 1 未満はエラー', () => {
    expect(validateGrowthFile('assets/growth.json', { ...raw(), hpScale: 0.5 }).ok).toBe(false);
  });

  it('hpScale は小数を読める', () => {
    const r = validateGrowthFile('assets/growth.json', { ...raw(), hpScale: 2.5 });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.hpScale).toBe(2.5);
  });

  it('正しい形を読む', () => {
    const r = validateGrowthFile('assets/growth.json', raw());
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual(raw());
  });

  it('maxLevel が 0 以下はエラー', () => {
    expect(validateGrowthFile('assets/growth.json', { ...raw(), maxLevel: 0 }).ok).toBe(false);
  });

  it('hitXp が小数はエラー（経験値が小数になるとリザルトに出てしまう）', () => {
    expect(validateGrowthFile('assets/growth.json', { ...raw(), hitXp: 0.5 }).ok).toBe(false);
  });

  it('assistRatio が 1 を超えるとエラー', () => {
    expect(validateGrowthFile('assets/growth.json', { ...raw(), assistRatio: 1.5 }).ok).toBe(false);
  });

  it('フィールドが欠けているとエラー', () => {
    const o: Record<string, unknown> = raw();
    delete o.clearXp;
    expect(validateGrowthFile('assets/growth.json', o).ok).toBe(false);
  });
});

describe('validateStageDef: joins / persuasions / villages', () => {
  const TALK = [{ speaker: 'roran', text: 'よろしく' }];
  const WIDE = {
    ...VALID_STAGE,
    mapRows: ['########', '#......#', '#.#....#', '#......#', '#......#', '########'],
    placement: { minY: 96, starts: [{ x: 48, y: 112 }] },
    enemies: [],
  };
  const FULL = {
    ...WIDE,
    joins: [{ unitId: 'ally05', level: 2, talk: TALK }],
    persuasions: [{
      unitId: 'ally06', level: 3, talk: TALK, foeId: 'ally06-foe',
      pos: { x: 80, y: 48 }, ai: { kind: 'aggressive' }, persuader: 'mist',
    }],
    villages: [
      { id: 'v1', col: 2, row: 2, text: '休めそうだ', effect: { type: 'heal' } },
      { id: 'v2', col: 1, row: 1, effect: { type: 'recruit', unitId: 'ally07', level: 1, talk: TALK } },
    ],
  };
  // v2 は歩けるマスなので、本物のテストは壁のマスに置く
  const OK = {
    ...FULL,
    villages: [
      { id: 'v1', col: 2, row: 2, text: '休めそうだ', effect: { type: 'heal' } },
      { id: 'v2', col: 0, row: 0, effect: { type: 'recruit', unitId: 'ally07', level: 1, talk: TALK } },
    ],
  };

  it('正しい 3 項目を読める', () => {
    const r = validateStageDef('stages/x.json', OK);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.joins).toEqual([{ unitId: 'ally05', level: 2, talk: [{ speaker: 'roran', text: 'よろしく', lineId: null }] }]);
    expect(r.value.persuasions[0]!.foeId).toBe('ally06-foe');
    expect(r.value.persuasions[0]!.persuader).toBe('mist');
    expect(r.value.villages[0]).toEqual({ id: 'v1', col: 2, row: 2, text: '休めそうだ', npc: null, talk: [], effect: { type: 'heal' } });
    const v2 = r.value.villages[1]!;
    expect(v2.text).toBeNull();
    expect(v2.effect.type === 'recruit' && v2.effect.recruit.unitId).toBe('ally07');
  });

  it('省略すると空の配列になる', () => {
    const r = validateStageDef('stages/x.json', VALID_STAGE);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.joins).toEqual([]);
      expect(r.value.persuasions).toEqual([]);
      expect(r.value.villages).toEqual([]);
    }
  });

  const withVillage = (v: unknown) => validateStageDef('stages/x.json', { ...WIDE, villages: [v] });

  it('歩けるマスに村を置くとエラー', () => {
    const r = withVillage({ id: 'v1', col: 1, row: 1, text: 'x', effect: { type: 'heal' } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'villages[0]' && e.reason.includes('とおれない'))).toBe(true);
  });

  it('マップの外の村はエラー', () => {
    expect(withVillage({ id: 'v1', col: 99, row: 0, text: 'x', effect: { type: 'heal' } }).ok).toBe(false);
  });

  it('recruit の村に text を書くとエラー', () => {
    const r = withVillage({
      id: 'v1', col: 0, row: 0, text: 'x',
      effect: { type: 'recruit', unitId: 'ally07', level: 1, talk: TALK },
    });
    expect(r.ok).toBe(false);
  });

  it('recruit 以外の村は text が必須', () => {
    expect(withVillage({ id: 'v1', col: 0, row: 0, effect: { type: 'heal' } }).ok).toBe(false);
  });

  it('stat の stat が luck ならエラー', () => {
    const r = withVillage({ id: 'v1', col: 0, row: 0, text: 'x', effect: { type: 'stat', stat: 'luck', amount: 1 } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'villages[0].effect.stat')).toBe(true);
  });

  it('amount は 1 以上の整数、effect.type は 6 つのどれか', () => {
    expect(withVillage({ id: 'v1', col: 0, row: 0, text: 'x', effect: { type: 'xp', amount: 0 } }).ok).toBe(false);
    expect(withVillage({ id: 'v1', col: 0, row: 0, text: 'x', effect: { type: 'powerUp', amount: 1.5 } }).ok).toBe(false);
    expect(withVillage({ id: 'v1', col: 0, row: 0, text: 'x', effect: { type: 'magic' } }).ok).toBe(false);
    expect(withVillage({ id: 'v1', col: 0, row: 0, text: 'x', effect: { type: 'stat', stat: 'guard', amount: 2 } }).ok).toBe(true);
  });

  it('村の id の重複・同じマスの重複を弾く', () => {
    const a = { id: 'v1', col: 0, row: 0, text: 'x', effect: { type: 'heal' } };
    const dupId = validateStageDef('stages/x.json', { ...WIDE, villages: [a, { ...a, col: 1, row: 0 }] });
    expect(dupId.ok).toBe(false);
    const dupCell = validateStageDef('stages/x.json', { ...WIDE, villages: [a, { ...a, id: 'v2' }] });
    expect(dupCell.ok).toBe(false);
  });

  it('level は 1 以上の整数', () => {
    for (const level of [0, 1.5]) {
      const r = validateStageDef('stages/x.json', { ...WIDE, joins: [{ unitId: 'ally05', level, talk: TALK }] });
      expect(r.ok).toBe(false);
    }
  });

  it('persuasions の pos が線より下だとエラー', () => {
    const p = { ...OK.persuasions[0]!, pos: { x: 80, y: 144 } };
    const r = validateStageDef('stages/x.json', { ...OK, persuasions: [p] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'persuasions[0].pos')).toBe(true);
  });

  it('persuasions の pos が壁にかかるとエラー', () => {
    const p = { ...OK.persuasions[0]!, pos: { x: 80, y: 80 } };
    expect(validateStageDef('stages/x.json', { ...OK, persuasions: [p] }).ok).toBe(false);
  });
});

describe('validateStageDef: darkness と light', () => {
  const LEGEND = {
    '.': { terrain: null, walkable: true },
    '#': { terrain: null, walkable: false },
    C: { terrain: null, walkable: false, light: 72 },
  };
  const ROWS = ['####', '#C.#', '#..#', '####'];
  const base = { ...VALID_STAGE, mapRows: ROWS, legend: LEGEND, darkness: 0.7 };

  it('darkness と light を 読む', () => {
    const r = validateStageDef('stages/x.json', base);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.darkness).toBe(0.7);
      expect(r.value.legend?.C?.light).toBe(72);
    }
  });

  it.each([[0], [0.95], ['0.5']])('darkness が %s だと 弾く', (darkness) => {
    const r = validateStageDef('stages/x.json', { ...base, darkness });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'darkness')).toBe(true);
  });

  it.each([[4], [200], [72.5]])('light が %s だと 弾く', (light) => {
    const r = validateStageDef('stages/x.json', {
      ...base, legend: { ...LEGEND, C: { terrain: null, walkable: false, light } },
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'legend.C.light')).toBe(true);
  });

  it('darkness が ないのに light が あると 弾く', () => {
    const { darkness: _d, ...noDark } = base;
    const r = validateStageDef('stages/x.json', noDark);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      const e = r.errors.find((x) => x.path === 'legend.C.light');
      expect(e).toBeDefined();
      expect(e?.reason).toContain('darkness');
    }
  });

  it('darkness も light も 書かない ステージは 今までどおり 読める', () => {
    const r = validateStageDef('stages/x.json', VALID_STAGE);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.darkness).toBeUndefined();
  });
});

describe('村人', () => {
  const NPC = { id: 'npc01', name: '村の 人', color: '#a08860', sprites: { face: 'npc01-face.png' } };

  it('村人は id・name・color・sprites.face を持つ', () => {
    const r = validateNpcDef('npcs/npc01.json', NPC);
    expect(r).toEqual({ ok: true, value: { ...NPC, sprites: { face: 'npc01-face.png', faceSmall: null } } });
  });

  it('sprites.face は null も書ける', () => {
    const r = validateNpcDef('npcs/npc01.json', { ...NPC, sprites: { face: null } });
    expect(r.ok && r.value.sprites.face).toBeNull();
  });

  it('村人の sprites.face が文字列でも null でもないと不正', () => {
    const r = validateNpcDef('npcs/npc01.json', { ...NPC, sprites: { face: 3 } });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors[0]?.path).toBe('sprites.face');
  });

  it('name が無いと不正', () => {
    const { name: _name, ...rest } = NPC;
    expect(validateNpcDef('npcs/npc01.json', rest).ok).toBe(false);
  });
});

describe('validateStageDef: 村の npc と talk', () => {
  const WIDE = {
    ...VALID_STAGE,
    mapRows: ['########', '#......#', '#.#....#', '#......#', '#......#', '########'],
    placement: { minY: 96, starts: [{ x: 48, y: 112 }] },
    enemies: [],
  };
  const village = (extra: Record<string, unknown>) => ({
    id: 'v1', col: 2, row: 2, text: '{visitor}は 休めた', effect: { type: 'heal' }, ...extra,
  });
  const read = (v: unknown, extra: Record<string, unknown> = {}) =>
    validateStageDef('stages/x.json', { ...WIDE, villages: [v], ...extra });

  it('村は npc と talk を書ける', () => {
    const r = read(village({ npc: 'npc01', talk: [{ speaker: 'npc01', text: 'ようこそ' }] }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.villages[0]).toMatchObject({
      npc: 'npc01', talk: [{ speaker: 'npc01', text: 'ようこそ', lineId: null }],
    });
  });

  it('npc と talk を省略すると null と空の配列', () => {
    const r = read(village({}));
    expect(r.ok && r.value.villages[0]).toMatchObject({ npc: null, talk: [] });
  });

  it('talk の話し手に $visitor を書ける', () => {
    const r = read(village({ talk: [{ speaker: VISITOR_SPEAKER, text: 'こんにちは' }] }));
    expect(r.ok).toBe(true);
    expect(VISITOR_SPEAKER).toBe('$visitor');
  });

  it('intro の話し手に $visitor は書けない', () => {
    const r = read(village({}), { intro: [{ speaker: VISITOR_SPEAKER, text: 'こんにちは' }] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'intro[0].speaker')).toBe(true);
  });
});

describe('validateStageDef: parTimes（目安の時間）', () => {
  const read = (parTimes: unknown) => validateStageDef('stages/stage1.json', { ...VALID_STAGE, parTimes });
  it('金・銀・銅の秒を読む', () => {
    const r = read({ gold: 30, silver: 60, bronze: 90 });
    expect(r.ok && r.value.parTimes).toEqual({ gold: 30, silver: 60, bronze: 90 });
  });
  it('parTimes が無いステージは、その欄を名指しして弾く', () => {
    const { parTimes: _drop, ...missing } = VALID_STAGE;
    const r = validateStageDef('stages/stage1.json', missing);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.path === 'parTimes' && e.file === 'stages/stage1.json')).toBe(true);
  });
  it('整数でない・1 未満・文字は弾く', () => {
    for (const bad of [{ gold: 0, silver: 60, bronze: 90 }, { gold: 30.5, silver: 60, bronze: 90 }, { gold: '30', silver: 60, bronze: 90 }, { gold: 30, silver: 60 }]) {
      expect(read(bad).ok).toBe(false);
    }
  });
  it('金 < 銀 < 銅 でなければ弾く（等しいも不可）', () => {
    for (const bad of [{ gold: 60, silver: 60, bronze: 90 }, { gold: 30, silver: 90, bronze: 90 }, { gold: 90, silver: 60, bronze: 30 }]) {
      const r = read(bad);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.some((e) => e.path.startsWith('parTimes'))).toBe(true);
    }
  });
});

describe('faceSmall（小さい顔）', () => {
  const unit = (sprites: unknown) => validateUnitDef('assets/units/roran.json', { ...VALID_UNIT, sprites });

  it('faceSmall を読む', () => {
    const r = unit({ face: 'a-face.png', faceSmall: 'a-face-small.png' });
    expect(r.ok && r.value.sprites.faceSmall).toBe('a-face-small.png');
  });

  it('faceSmall が文字列でも null でもないとエラー', () => {
    const r = unit({ face: 'a-face.png', faceSmall: 3 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('sprites.faceSmall');
  });

  it('face が無く faceSmall だけだとエラー', () => {
    const r = unit({ faceSmall: 'a-face-small.png' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('sprites.faceSmall');
  });

  it('村人も faceSmall を読み、face が無いとエラー', () => {
    const npc = { id: 'npc01', name: '村の 人', color: '#a08860' };
    const ok = validateNpcDef('npcs/npc01.json', { ...npc, sprites: { face: 'a.png', faceSmall: 'a-small.png' } });
    expect(ok.ok && ok.value.sprites).toEqual({ face: 'a.png', faceSmall: 'a-small.png' });
    const ng = validateNpcDef('npcs/npc01.json', { ...npc, sprites: { faceSmall: 'a-small.png' } });
    expect(ng.ok).toBe(false);
    if (!ng.ok) expect(ng.errors[0]?.path).toBe('sprites.faceSmall');
  });
});

describe('xpRate（経験値の倍率）', () => {
  it('xpRate を読む', () => {
    const r = validateUnitDef('units/x.json', { ...VALID_UNIT, xpRate: 0.5 });
    expect(r.ok && r.value.xpRate).toBe(0.5);
  });

  it('xpRate が無ければ undefined（省略時 1 は読む側で補う）', () => {
    const r = validateUnitDef('units/x.json', VALID_UNIT);
    expect(r.ok).toBe(true);
    expect(r.ok && r.value.xpRate).toBeUndefined();
  });

  it.each([0, 1.5, -1])('xpRate %s は読み込みで弾く', (bad) => {
    const r = validateUnitDef('units/x.json', { ...VALID_UNIT, xpRate: bad });
    expect(!r.ok && r.errors.some((e) => e.path === 'xpRate')).toBe(true);
  });
});

describe('敵の定義に仲間だけの項目を書いたとき', () => {
  it('xpRate はエラー（敵には効かないのに黙って通さない）', () => {
    const r = validateEnemyDef('enemies/x.json', { ...VALID_ENEMY, xpRate: 0.5 });
    expect(!r.ok && r.errors.some((e) => e.path === 'xpRate')).toBe(true);
  });

  it('attack: heal はエラー（敵は回復専門にならない）', () => {
    const r = validateEnemyDef('enemies/x.json', { ...VALID_ENEMY, attack: 'heal' });
    expect(!r.ok && r.errors.some((e) => e.path === 'attack')).toBe(true);
  });
});

describe('validateStageDef: barred', () => {
  it('省略時は []、書けば読める', () => {
    const none = validateStageDef('stages/x.json', VALID_STAGE);
    expect(none.ok && none.value.barred).toEqual([]);
    const one = validateStageDef('stages/x.json', { ...VALID_STAGE, barred: ['ally06'] });
    expect(one.ok && one.value.barred).toEqual(['ally06']);
  });

  it('配列でなければ弾く', () => {
    const r = validateStageDef('stages/x.json', { ...VALID_STAGE, barred: 'ally06' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]?.path).toBe('barred');
  });
});

describe('validateStageDef: static と boss', () => {
  const boss = (over: Record<string, unknown> = {}) => ({ ...VALID_STAGE, victory: { type: 'boss', defId: 'narazumono' }, ...over });

  it('ai: static を読む', () => {
    const r = validateStageDef('stages/x.json', {
      ...VALID_STAGE, enemies: [{ defId: 'narazumono', pos: { x: 80, y: 48 }, ai: { kind: 'static' } }],
    });
    expect(r.ok && r.value.enemies[0]!.ai).toEqual({ kind: 'static' });
  });

  it('victory: boss を読む', () => {
    const r = validateStageDef('stages/x.json', boss());
    expect(r.ok && r.value.victory).toEqual({ type: 'boss', defId: 'narazumono' });
  });

  it('boss の相手を説得の相手にも書くとエラー', () => {
    const r = validateStageDef('stages/x.json', boss({
      persuasions: [{
        unitId: 'ally06', level: 3, talk: [{ speaker: 'roran', text: 'よろしく' }], foeId: 'narazumono',
        pos: { x: 80, y: 48 }, ai: { kind: 'aggressive' }, persuader: 'mist',
      }],
    }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.path)).toEqual(['victory.defId']);
  });

  it('boss の相手が最初の敵にいない・2 体いる・defId が無いとエラー', () => {
    const enemy = VALID_STAGE.enemies[0]!;
    const cases: [Record<string, unknown>, string][] = [
      [boss({ victory: { type: 'boss', defId: 'garum' } }), 'victory.defId'],
      [boss({ enemies: [enemy, enemy] }), 'victory.defId'],
      [boss({ victory: { type: 'boss' } }), 'victory.defId'],
      // 波にも同じ defId がいると、最初の 1 体を倒しても勝ちにならない
      [boss({ waves: [{ at: 20, enemies: [{ defId: 'narazumono', pos: { x: 48, y: 48 } }] }] }), 'victory.defId'],
    ];
    for (const [raw, path] of cases) {
      const r = validateStageDef('stages/x.json', raw);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.map((e) => e.path)).toContain(path);
    }
  });
});

describe('validateEnemyDef: spell（大魔法）', () => {
  const spell = { radius: 48, interval: 8, warn: 3, power: 20 };

  it('4 つの数字を読む', () => {
    const r = validateEnemyDef('enemies/x.json', { ...VALID_ENEMY, spell });
    expect(r.ok && r.value.spell).toEqual(spell);
  });

  it('warn が interval 以上ならエラー（丸が 2 つ重なる）', () => {
    const r = validateEnemyDef('enemies/x.json', { ...VALID_ENEMY, spell: { ...spell, warn: 8 } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.path)).toContain('spell.warn');
  });

  it('0 以下の数字はエラー', () => {
    for (const key of ['radius', 'interval', 'warn', 'power'] as const) {
      const r = validateEnemyDef('enemies/x.json', { ...VALID_ENEMY, spell: { ...spell, [key]: 0 } });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.map((e) => e.path)).toContain(`spell.${key}`);
    }
  });

  it('仲間の定義には書けない', () => {
    const r = validateUnitDef('units/x.json', { ...VALID_UNIT, spell });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.path)).toContain('spell');
  });
});

describe('会話の行の when', () => {
  const read = (extra: Record<string, unknown>) => validateStageDef('stages/x.json', { ...VALID_STAGE, ...extra });
  const line = (when: unknown) => ({ speaker: null, text: 'あ', when });

  it('書いた条件を読む。省略すると when を付けない', () => {
    const when = { phase: ['start', 'truth'], member: ['roran'], garumItems: 'all' };
    const r = read({ intro: [line(when), { speaker: null, text: 'い' }] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.intro![0]!.when).toEqual(when);
    expect('when' in r.value.intro![1]!).toBe(false);
  });

  it('空・知らないキー・知らない値はエラー', () => {
    for (const when of [{}, { foo: 1 }, { phase: ['nashi'] }, { phase: [] }, { garumItems: 'some' }, { member: [] }, 1]) {
      expect(read({ intro: [line(when)] }).ok, JSON.stringify(when)).toBe(false);
    }
  });

  it('visitor・notVisitor は村の talk にだけ書ける', () => {
    for (const key of ['visitor', 'notVisitor']) {
      const bad = [line({ [key]: ['roran'] })];
      expect(read({ intro: bad }).ok, `intro ${key}`).toBe(false);
      expect(read({ outro: bad }).ok, `outro ${key}`).toBe(false);
      expect(read({ joins: [{ unitId: 'ally05', level: 1, talk: bad }] }).ok, `joins ${key}`).toBe(false);
    }
  });

  it('visit は村の talk にだけ、true か false で書ける', () => {
    const bad = [line({ visit: true })];
    expect(read({ intro: bad }).ok, 'intro').toBe(false);
    expect(read({ outro: bad }).ok, 'outro').toBe(false);
    expect(read({ joins: [{ unitId: 'ally05', level: 1, talk: bad }] }).ok, 'joins').toBe(false);
    const item = read({ items: [{ id: 'pendant', col: 1, row: 1, talk: bad, hint: [{ text: 'あ' }] }] });
    expect(item.ok ? [] : item.errors.map((x) => x.path)).toEqual(['items[0].talk[0].when.visit']);
    const errs = makeCtx('x.json');
    expect(readTalk(errs, 'talk', [line({ visit: false })], true)[0]!.when).toEqual({ visit: false });
    expect(errs.errors).toEqual([]);
    readTalk(errs, 'talk', [line({ visit: 'yes' })], true);
    expect(errs.errors.map((x) => x.path)).toEqual(['talk[0].when.visit']);
  });

  it('notItem はどの会話にも書けて、知らないアイテムはエラー', () => {
    const r = read({ intro: [line({ notItem: ['pendant'] })] });
    expect(r.ok && r.value.intro?.[0]?.when).toEqual({ notItem: ['pendant'] });
    expect(read({ intro: [line({ notItem: ['nashi'] })] }).ok).toBe(false);
  });

  it('notMember はどの会話にも書ける', () => {
    const r = read({ intro: [line({ notMember: ['ally06'] })] });
    expect(r.ok && r.value.intro?.[0]?.when).toEqual({ notMember: ['ally06'] });
  });
});

describe('validateStageDef: items', () => {
  const LINE = [{ text: '光っている' }];
  const ROOM = {
    ...VALID_STAGE,
    mapRows: ['########', '#......#', '#.#....#', '#......#', '#......#', '########'],
    placement: { minY: 96, starts: [{ x: 48, y: 112 }] },
    enemies: [],
  };
  const ITEM = { id: 'pendant', col: 4, row: 1, talk: LINE, hint: LINE };
  const pathsOf = (items: unknown): string[] => {
    const r = validateStageDef('stages/x.json', { ...ROOM, items });
    return r.ok ? [] : r.errors.map((x) => x.path);
  };

  it('読める。省略すると []', () => {
    const r = validateStageDef('stages/x.json', { ...ROOM, items: [ITEM] });
    expect(r.ok && r.value.items).toEqual([
      { ...ITEM, talk: [{ speaker: null, text: '光っている', lineId: null }], hint: [{ speaker: null, text: '光っている', lineId: null }] },
    ]);
    const none = validateStageDef('stages/x.json', ROOM);
    expect(none.ok && none.value.items).toEqual([]);
  });

  it('歩けないマス・マップの外・配置の範囲・空の会話・知らない id・村の話し手は弾く', () => {
    expect(pathsOf([{ ...ITEM, col: 2, row: 2 }])).toEqual(['items[0]']);
    expect(pathsOf([{ ...ITEM, col: 40 }])).toEqual(['items[0]']);
    expect(pathsOf([{ ...ITEM, row: 3 }])).toEqual(['items[0]']);
    expect(pathsOf([{ ...ITEM, talk: [] }])).toEqual(['items[0].talk']);
    expect(pathsOf([{ ...ITEM, hint: [] }])).toEqual(['items[0].hint']);
    expect(pathsOf([{ ...ITEM, id: 'nashi' }])).toEqual(['items[0].id']);
    expect(pathsOf([{ ...ITEM, talk: [{ speaker: VISITOR_SPEAKER, text: 'x' }] }])).toEqual(['items[0].talk[0].speaker']);
  });
});

describe('validateEnemyDef: mistGuard（黒い霧の守り）', () => {
  const read = (mistGuard: unknown) => validateEnemyDef('enemies/x.json', { ...VALID_ENEMY, mistGuard });
  it('0〜1 の、増えていく 3 つの倍率だけを読む', () => {
    const r = read([0, 0.1, 0.1]);
    expect(r.ok && r.value.mistGuard).toEqual([0, 0.1, 0.1]);
    for (const bad of [[0.1, 0.2], [0.3, 0.2, 0.4], [0.1, 0.2, 1.5], 0.1]) expect(read(bad).ok, JSON.stringify(bad)).toBe(false);
  });
  it('仲間には書けない', () => {
    expect(validateUnitDef('units/x.json', { ...VALID_UNIT, mistGuard: [0, 0, 0] }).ok).toBe(false);
  });
});
