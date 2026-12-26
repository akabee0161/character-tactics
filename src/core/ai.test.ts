import { describe, expect, it } from 'vitest';
import { AI_BEHAVIORS } from './ai';
import { makeGrid } from './field';
import type { AiDef } from '../engine/schema/stage-rules';
import type { Unit } from './types';

// 横に長い部屋。真ん中に壁が1列ある
const GRID = makeGrid(32, [
  '################',
  '#..............#',
  '#..............#',
  '#######.########',
  '#..............#',
  '#..............#',
  '################',
]);

function unit(uid: string, x: number, y: number, def: AiDef | null, home = { x, y }): Unit {
  return {
    uid, pos: { x, y }, retired: false, side: def ? 'enemy' : 'player', lastHitBy: null, damagedBy: [],
    ai: def ? { def, mode: 'idle', alerted: false, targetUid: null, home, spottedAt: null } : null,
  } as unknown as Unit;
}

function run(kind: AiDef['kind'], self: Unit, hostiles: Unit[]) {
  return AI_BEHAVIORS[kind]({ self, hostiles, grid: GRID });
}

describe('sentry', () => {
  const def: AiDef = { kind: 'sentry', sightRange: 100 };

  it('だれも いなければ idle', () => {
    const self = unit('e1', 100, 48, def);
    expect(run('sentry', self, [])).toEqual({ mode: 'idle', targetUid: null, goal: null });
  });

  it('さくてき はんいに はいったら chase', () => {
    const self = unit('e1', 100, 48, def);
    const p = unit('p1', 160, 48, null);
    const d = run('sentry', self, [p]);
    expect(d.mode).toBe('chase');
    expect(d.targetUid).toBe('p1');
    expect(d.goal).toEqual({ x: 160, y: 48 });
  });

  it('さくてき はんいの そとなら idle の まま', () => {
    const self = unit('e1', 100, 48, def);
    const p = unit('p1', 400, 48, null);
    expect(run('sentry', self, [p]).mode).toBe('idle');
  });

  it('かべごしの あいてには きづかない', () => {
    // (3,1) と (3,4) の間には y=3 の壁がある
    const self = unit('e1', 112, 48, def);
    const p = unit('p1', 112, 144, null);
    expect(run('sentry', self, [p]).mode).toBe('idle');
  });

  it('もっとも ちかい あいてを えらぶ', () => {
    const self = unit('e1', 100, 48, def);
    const near = unit('near', 140, 48, null);
    const far = unit('far', 180, 48, null);
    expect(run('sentry', self, [far, near]).targetUid).toBe('near');
  });

  it('たおれた あいては ねらわない', () => {
    const self = unit('e1', 100, 48, def);
    const p = unit('p1', 140, 48, null);
    p.retired = true;
    expect(run('sentry', self, [p]).mode).toBe('idle');
  });

  it('みうしなったら home へ return', () => {
    const self = unit('e1', 200, 48, def, { x: 100, y: 48 });
    const d = run('sentry', self, []);
    expect(d.mode).toBe('return');
    expect(d.goal).toEqual({ x: 100, y: 48 });
    expect(d.targetUid).toBeNull();
  });

  it('home に ついたら idle に もどる', () => {
    const self = unit('e1', 100, 48, def, { x: 100, y: 48 });
    expect(run('sentry', self, []).mode).toBe('idle');
  });

  it('もどる とちゅうでも みつけたら chase に もどる', () => {
    const self = unit('e1', 200, 48, def, { x: 100, y: 48 });
    const p = unit('p1', 240, 48, null);
    expect(run('sentry', self, [p]).mode).toBe('chase');
  });
});

describe('aggressive', () => {
  const def: AiDef = { kind: 'aggressive' };

  it('さくてき はんいを むしして いちばん ちかい あいてを おう', () => {
    const self = unit('e1', 100, 48, def);
    const p = unit('p1', 440, 48, null);
    const d = run('aggressive', self, [p]);
    expect(d.mode).toBe('chase');
    expect(d.targetUid).toBe('p1');
  });

  it('かべごしでも おう', () => {
    const self = unit('e1', 112, 48, def);
    const p = unit('p1', 112, 144, null);
    expect(run('aggressive', self, [p]).mode).toBe('chase');
  });

  it('あいてが いなければ idle', () => {
    const self = unit('e1', 100, 48, def);
    expect(run('aggressive', self, [])).toEqual({ mode: 'idle', targetUid: null, goal: null });
  });

  it('home には もどらない', () => {
    const self = unit('e1', 400, 48, def, { x: 100, y: 48 });
    expect(run('aggressive', self, []).mode).toBe('idle');
  });
});

describe('guard', () => {
  const def: AiDef = { kind: 'guard', post: { x: 100, y: 48 }, leash: 120, sightRange: 100 };

  it('post に いて だれも いなければ idle', () => {
    const self = unit('e1', 100, 48, def);
    expect(run('guard', self, []).mode).toBe('idle');
  });

  it('さくてき はんいに はいったら chase', () => {
    const self = unit('e1', 100, 48, def);
    const p = unit('p1', 160, 48, null);
    expect(run('guard', self, [p]).targetUid).toBe('p1');
  });

  it('一度 alerted になったら、持ち場（post）から遠く、索敵範囲の外でも追い続ける（leash は見ない）', () => {
    const self = unit('e1', 400, 48, def);   // post から 300 > leash 120
    self.ai!.alerted = true;
    const p = unit('p1', 40, 48, null);   // 距離 360 で、索敵範囲（100）の外
    const d = run('guard', self, [p]);
    expect(d.mode).toBe('chase');
    expect(d.targetUid).toBe('p1');
  });

  it('まだ alerted でなければ、索敵範囲の外の相手は追わない', () => {
    const self = unit('e1', 100, 48, def);
    const p = unit('p1', 600, 48, null);
    expect(run('guard', self, [p]).mode).toBe('idle');
  });

  it('alerted でも、追う相手がいなくなったら post へ戻る', () => {
    const self = unit('e1', 240, 48, def);
    self.ai!.alerted = true;
    const d = run('guard', self, []);
    expect(d.mode).toBe('return');
    expect(d.goal).toEqual({ x: 100, y: 48 });
  });

  it('alerted でも、歩けないマスの上の相手は追わない', () => {
    const self = unit('e1', 100, 48, def);
    self.ai!.alerted = true;
    const flyer = unit('fly', 112, 112, null);
    expect(run('guard', self, [flyer]).mode).not.toBe('chase');
  });

  it('post は home と べつに もてる', () => {
    const self = unit('e1', 100, 48, def, { x: 400, y: 48 });
    expect(run('guard', self, []).mode).toBe('idle');   // home ではなく post を見る
  });

  it('post に もどる とちゅうは return', () => {
    const self = unit('e1', 180, 48, def);
    expect(run('guard', self, []).goal).toEqual({ x: 100, y: 48 });
  });

  it('かべごしの あいてには きづかない', () => {
    const self = unit('e1', 112, 48, { kind: 'guard', post: { x: 112, y: 48 }, leash: 200, sightRange: 200 });
    const p = unit('p1', 112, 144, null);
    expect(run('guard', self, [p]).mode).toBe('idle');
  });
});

describe('aggressive: 飛行の相手', () => {
  const wallCell = () => expect(GRID.walkable[3 * GRID.cols + 3]).toBe(false);

  it('歩けないマスの上の相手しかいなければ、追わずに idle（届かない相手を追って固まらない）', () => {
    const self = unit('e1', 48, 48, { kind: 'aggressive' });
    const flyer = unit('p1', 96, 96, null); // 壁の行（y:96 は '#' の段）
    wallCell();
    expect(run('aggressive', self, [flyer])).toEqual({ mode: 'idle', targetUid: null, goal: null });
  });

  it('歩けないマスの上の相手が一番近くても、届く相手のうち一番近い方を追う', () => {
    const self = unit('e1', 48, 48, { kind: 'aggressive' });
    const flyer = unit('p1', 96, 96, null);
    const walker = unit('p2', 400, 48, null);
    wallCell();
    const d = run('aggressive', self, [flyer, walker]);
    expect(d.mode).toBe('chase');
    expect(d.targetUid).toBe('p2');
  });
});

describe('攻撃を受けたら動く', () => {
  const shot = (self: Unit, uid: string) => { self.damagedBy = [uid]; self.lastHitBy = uid; };

  it('sentry: 索敵範囲の外から撃たれても、撃った相手を追う', () => {
    const self = unit('e1', 100, 48, { kind: 'sentry', sightRange: 100 });
    const p = unit('p1', 400, 48, null);
    shot(self, 'p1');
    const d = run('sentry', self, [p]);
    expect(d.mode).toBe('chase');
    expect(d.targetUid).toBe('p1');
  });

  it('sentry: 壁ごしに撃たれても追う', () => {
    const self = unit('e1', 112, 48, { kind: 'sentry', sightRange: 100 });
    const p = unit('p1', 112, 144, null);
    shot(self, 'p1');
    expect(run('sentry', self, [p]).mode).toBe('chase');
  });

  it('guard: leash を超えていても、撃った相手を追う', () => {
    const self = unit('e1', 240, 48, { kind: 'guard', post: { x: 100, y: 48 }, leash: 120, sightRange: 100 });
    const p = unit('p1', 400, 48, null);
    shot(self, 'p1');
    expect(run('guard', self, [p]).targetUid).toBe('p1');
  });

  it('撃った相手が倒れたら、元の動き（post へ戻る）に戻る', () => {
    const self = unit('e1', 240, 48, { kind: 'guard', post: { x: 100, y: 48 }, leash: 120, sightRange: 100 });
    const p = unit('p1', 400, 48, null);
    p.retired = true;
    shot(self, 'p1');
    expect(run('guard', self, [p]).mode).toBe('return');
  });

  it('最後に撃った相手が倒れていれば、ほかに撃った相手を追う', () => {
    const self = unit('e1', 100, 48, { kind: 'sentry', sightRange: 100 });
    const dead = unit('p1', 140, 48, null);
    dead.retired = true;
    const alive = unit('p2', 300, 48, null);
    self.damagedBy = ['p2', 'p1'];
    self.lastHitBy = 'p1';
    expect(run('sentry', self, [dead, alive]).targetUid).toBe('p2');
  });
});

describe('飛行の仲間（歩けないマスの上）は追わない', () => {
  it('sentry: 歩けないマスの上の相手には反応せず、歩ける相手を選ぶ', () => {
    const self = unit('e1', 100, 48, { kind: 'sentry', sightRange: 200 });
    const flyer = unit('fly', 112, 112, null);   // y=3 の壁の上（歩けない）
    const walker = unit('p1', 180, 48, null);
    expect(run('sentry', self, [flyer, walker]).targetUid).toBe('p1');
    expect(run('sentry', self, [flyer]).mode).toBe('idle');
  });

  it('撃ってきた相手が飛行の仲間なら追わない（経路が無く止まるため）', () => {
    const self = unit('e1', 100, 48, { kind: 'sentry', sightRange: 100 });
    const flyer = unit('fly', 112, 112, null);
    self.damagedBy = ['fly'];
    self.lastHitBy = 'fly';
    expect(run('sentry', self, [flyer]).mode).toBe('idle');
  });
});

describe('static', () => {
  const def: AiDef = { kind: 'static' };
  const idle = { mode: 'idle', targetUid: null, goal: null };

  it('目の前に仲間がいても動かない', () => {
    const self = unit('e1', 64, 64, def);
    expect(run('static', self, [unit('p1', 96, 64, null)])).toEqual(idle);
  });

  it('攻撃された後でも動かない', () => {
    const self = unit('e1', 64, 64, def);
    self.damagedBy = ['p1'];
    self.lastHitBy = 'p1';
    expect(run('static', self, [unit('p1', 96, 64, null)])).toEqual(idle);
  });
});
