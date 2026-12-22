;/**
 * ステージの難易度を測るボットと、通しの実行・集計（純ロジック。window などには触れない）。
 *
 * ボットの動かし方（のちに表の数字を読む人のため）。勝ちの条件で動きが変わる。reach は「敵を全部倒してからゴールへ」、
 * survive・annihilate は「敵を倒し続け、敵が 0 体ならその場に留まる」（ゴールが無いので、ゴールの円を避ける処理も reach のときだけ）:
 * - 配置は placement.starts のまま（createBattleState が決める）。
 * - 生きている敵がいる間、生きている味方全員が、その味方から見て最寄りの敵の位置へ move する
 *   （歩きながら攻撃する移動なので、詰めながら戦う）。ゴールへは向かわない。
 *   目標（敵の uid・村・ゴール）が変わったときと、60 tick ごとに出し直す。
 *   ただし交戦中（engagedWith あり）の味方には出さない（move は交戦を解き、攻撃のクールダウンを振り出しに戻すため）。
 * - 説得の相手（persuasion が付いた生きている敵）は、persuader の defId を持つ生きている味方 1 人
 *   （先に並んだ方）だけが目標にし、ほかの味方の最寄りの敵の候補から外す。説得の相手以外の敵がいなくなれば、
 *   全員が相手へ向かう。persuader が死んでいる（いない）ときは普通の敵として扱う。
 * - 敵（説得の相手を含む）への move の目的地は、goalSafeDest でゴールの半径 + 20 の外へ押し出す
 *   （敵が残ったままゴールに入って勝つ、を防ぐ。ゲームの決まりは変えない）。
 * - 敵が 0 体で、まだ出ていない波（wavesSpawned < waves.length）があれば、その場に留まる（move を出さない）。
 *   湧き残りも無く敵が全滅したら、reach は全員がゴール（victory.pos）へ move する（survive・annihilate は留まる）。
 * - 加入の村（recruit）があり、その unitId がまだ仲間にいなければ、最も speed が高い生きている味方 1 人
 *   （同じ speed なら先に並んだ方）を、敵より先に村のマスの中心へ向かわせる（歩けないマスなので
 *   resolveMoveDest が最寄りの歩けるマスに置き換える）。村を訪れた（state.visited）後は上の動きに戻る。
 * - 回復専門の仲間（attack が heal）は敵へ向かわない（敵と交戦せず、詰めると倒れるため）。HP の割合が一番低い生きている味方
 *   （自分を除く。全員満タンなら一番近い味方）に付いて歩く。ほかに味方がいなければ上の動きに任せる。
 * - 大魔法の予告の丸（state.spell）の中にいる味方は、交戦中でも、歩いて一番近い丸の外のマス（escapePoint）へ move する。
 *   ほかの move より先に出す（遅れの制限は同じ）。丸の外の味方には、向かう線が丸にかかる move を出さず
 *   （移動中の線がかかるなら、交戦中でも止める）、行き先が丸の中の必殺技と、着地点が丸の中の必殺技も出さない。
 * - 勝ちの条件が boss のときは、敵への move の目標をボスにする（説得と回復の扱いは上のまま）。
 * - 必殺技は canUseSkill が真のとき即座に出す。needsDest が 1 のものは、最寄りの生きている敵
 *   （距離が同じなら先に並んだ方）の位置を dest にする。敵がいなければ needsDest のものは出さない。
 *   本物のゲーム（main.ts）と同じく、skill コマンドとして step に渡す。
 * - 揺らぎ（seed は runBattle だけが使う。sim 本体は乱数を使わないため、ボット側で入れる）:
 *   beginBattle の前に、開始位置への味方の割り当て順を seed でシャッフルして置き直す（開始位置はすべて置ける位置なので必ず置ける。置けなければ例外）。
 *   味方 1 人ごとに 0〜1.5 秒（seed から決める）が過ぎるまで、その人に move を出さない（必殺技は出す）。
 * - 人の操作の遅れ（標準 HUMAN_LAG。2026-12-17 依頼者の指定。人は全員を毎 tick 同時には動かせないため）:
 *   move は全員を合わせて 0.5 秒に 1 回まで、必殺技は全員を合わせて 1 秒に 1 回まで。出したい move が複数あるときは、
 *   目標が変わった人を先、次に最後の指示から tick の長い人を先にして 1 つだけ出す（その人だけ記憶を更新する。
 *   同じ人ばかり選ばれて飢える人が出ない）。遅れを外す（NO_LAG）のはテストと、遅れなしの比べのときだけ。
 * - pendingRecruit が立ったら、次の tick の前に completeRecruit を呼ぶ（本物は会話のあとに呼ぶ）。
 * - 乱数は使わない。1 戦は戦闘時間 BATTLE_TIME_LIMIT 秒まで。超えたら timeout（負け扱い）。
 * 通し・ステージごとの測定・集計・帯・表は measure.ts。
 */
import { skillParam } from '../engine/registry';
import type { Registry } from '../engine/registry';
import type { StageDef } from '../engine/schema/stage';
import type { ReachCond } from '../engine/schema/stage-rules';
import { completeRecruit } from '../core/events';
import { cellCenter, cellIndexAt, computeFlowField, distance, distanceToSegment, flowDirection, hasClearPath, isWalkableAt } from '../core/field';
import { makeRng, nextFloat } from '../core/rng';
import { step } from '../core/sim';
import type { SimCommand } from '../core/sim';
import { canUseSkill, skillLanding } from '../core/skills';
import { inSpell } from '../core/spell';
import { wavesLeft } from '../core/spawns';
import { beginBattle, createBattleState, placeUnit } from '../core/state';
import type { BattleState, FlowField, Grid, PartyProgress, PendingSpell, Unit, Vec2 } from '../core/types';

export const BATTLE_DT = 1 / 60;
export const BATTLE_TIME_LIMIT = 900; // 秒
const MOVE_REISSUE_TICKS = 60;
const MAX_REACTION_DELAY = 1.5; // 秒
/** 敵が残る間、ゴールの半径にこの余白を足した円の内側へは向かわない */
export const GOAL_KEEP_OUT_MARGIN = 20;
/** 敵が残るのに、ゴールの半径にこの余白を足した円の内側へ入りかけた味方には、60 tick を待たず move を出し直す */
export const GOAL_ALERT_MARGIN = 14;
/** 大魔法から逃げるときは、丸の半径にこの余白を足した所より外のマスを選ぶ */
const SPELL_ESCAPE_MARGIN = 8;
export type BattleOutcome = {
  result: 'victory' | 'defeat' | 'timeout';
  seconds: number;
  deployed: number; // 出撃した人数（会話で加わった人も含む。最終）
  survivors: number; // 終了時に生きている味方の数
  enemiesLeft: number; // 終了時に生きている敵の数 + 湧き残りの数
  emptySeconds: number; // 戦闘中に、生きている敵が 1 体もいなかった秒数（波待ちの「ダレ」の目安。湧き残りは数えない）
  longestEmptySeconds: number; // 生きている敵が 1 体もいない状態が続いた、最長の秒数
  pinched: number; // 終了時に pinchShown が立っている味方の数（生きたまま PINCH_RATIO 以上から下回った仲間。一撃で倒れた仲間は数えない）
  state: BattleState;
};

const alive = (u: Unit): boolean => !u.retired && u.hp > 0;

/**
 * ゴールの中心から radius + margin より内側の点を、中心からの向きを保ってその円周へ押し出す。
 * 外側の点はそのまま。中心と同じ点は真下（y を増やす向き）へ押し出す
 */
export function goalSafeDest(dest: Vec2, victory: ReachCond, margin: number = GOAL_KEEP_OUT_MARGIN): Vec2 {
  const keep = victory.radius + margin;
  const dx = dest.x - victory.pos.x;
  const dy = dest.y - victory.pos.y;
  const d = Math.hypot(dx, dy);
  if (d >= keep) return dest;
  if (d === 0) return { x: victory.pos.x, y: victory.pos.y + keep };
  return { x: victory.pos.x + (dx / d) * keep, y: victory.pos.y + (dy / d) * keep };
}

/**
 * 目的地を、歩けるマスで、ゴールの立入禁止の円の外にある点にする。
 * goalSafeDest で押し出した先が歩けないマス（石など）だと、ゲームが最寄りの歩けるマスに置き換え、
 * それが円の中になることがある（s6 の石の列の裏）。歩けないときは、円の外の歩けるマスの中心のうち最も近いものにする。
 * 押し出した点が歩けるマスでも、そのマスの中心が円の中なら同じく寄せる（円の中のマスは経路の探索から外すので、
 * 目的地がそのマスだと道が見つからず、円を横切る目的地に戻ってしまう）
 */
export function walkableSafeDest(grid: Grid, dest: Vec2, victory: ReachCond): Vec2 {
  const keep = victory.radius + GOAL_KEEP_OUT_MARGIN;
  const safe = goalSafeDest(dest, victory);
  if (isWalkableAt(grid, safe) && distance(cellCenter(grid, cellIndexAt(grid, safe)), victory.pos) >= keep) return safe;
  let best: Vec2 | null = null;
  let bestD = Infinity;
  for (let i = 0; i < grid.walkable.length; i++) {
    if (grid.walkable[i] !== true) continue;
    const c = cellCenter(grid, i);
    if (distance(c, victory.pos) < keep) continue;
    const d = distance(c, safe);
    if (d < bestD) { best = c; bestD = d; }
  }
  return best ?? safe;
}

const WAYPOINT_STEP = 8; // px
const WAYPOINT_LOOKAHEAD = 240; // px

type AvoidanceCache = { blocked: Grid; fields: Map<number, FlowField> };
// 戦闘ごとに地図の実体は作り直されるので、中身（大きさ・歩けるマス・速さ・ゴール）が同じなら使い回す
const avoidanceCaches = new Map<string, AvoidanceCache>();

/**
 * ゴールの円の中を歩けないことにした地図と、dest のマスへの最短の道。
 * 道の計算は重いので、地図ごと・ゴールごと・dest のマスごとに覚える（敵が動いても同じマスなら使い回す）
 */
function avoidanceField(grid: Grid, dest: Vec2, victory: ReachCond): { blocked: Grid; field: FlowField } {
  const keep = victory.radius + GOAL_KEEP_OUT_MARGIN;
  const key = [
    grid.cols, grid.rows, grid.cell, victory.pos.x, victory.pos.y, keep,
    grid.walkable.map((w) => (w ? 1 : 0)).join(''), grid.speed.join(','),
  ].join('|');
  let cache = avoidanceCaches.get(key);
  if (!cache) {
    const walkable = grid.walkable.map((w, i) => {
      const c = cellCenter(grid, i);
      return w && distance(c, victory.pos) >= keep;
    });
    cache = { blocked: { ...grid, walkable }, fields: new Map() };
    avoidanceCaches.set(key, cache);
  }
  const cell = cellIndexAt(grid, dest);
  let field = cache.fields.get(cell);
  if (!field) { field = computeFlowField(cache.blocked, dest); cache.fields.set(cell, field); }
  return { blocked: cache.blocked, field };
}

/**
 * from から dest へ向かう途中でゴールの立入禁止の円（半径 + margin）に入らないための、次の目的地。
 * まっすぐ行けて円を通らなければ dest のまま。そうでなければ、円の中を歩けないことにした地図で
 * 最短の道を作り、その道をたどって「直進でき、円を通らない」いちばん先の点を返す（途中の点が取れなければ dest。
 * 道そのものが無いときは from）。
 * ステージによっては、敵のいる所への最短の道がゴールを横切る（s6 の上の通路など）ため。
 */
export function routeAvoidingGoal(grid: Grid, from: Vec2, dest: Vec2, victory: ReachCond): Vec2 {
  const keep = victory.radius + GOAL_KEEP_OUT_MARGIN;
  const clearOf = (a: Vec2, b: Vec2): boolean => hasClearPath(grid, a, b) && distanceToSegment(victory.pos, a, b) >= keep;
  // すでに円の中にいる（壁沿いにすべるなどで入りかけた）なら、まず円の外へ出る
  if (distance(from, victory.pos) < keep) return walkableSafeDest(grid, from, victory);
  if (clearOf(from, dest)) return dest;
  const { blocked, field } = avoidanceField(grid, dest, victory);
  // 出発のマスそのものが円の中扱い（マスの中心が円の中）なら、道の探索の外にいる。まず円の外のマスへ出る
  const fromCell = cellIndexAt(grid, from);
  if (fromCell >= 0 && grid.walkable[fromCell] === true && blocked.walkable[fromCell] !== true) {
    // 脱出先まで直進でき、その線がゴールの勝利半径に入らないときだけ向かう。無ければその場に留まる
    const esc = walkableSafeDest(grid, from, victory);
    return hasClearPath(grid, from, esc) && distanceToSegment(victory.pos, from, esc) >= victory.radius + 1 ? esc : from;
  }
  // 円を避けては dest へ行けない（道が見つからない）なら、円を横切る dest へは向かわず、その場に留まる
  if ((field.dist[fromCell] ?? -1) < 0) return from;
  let pos = from;
  let best: Vec2 | null = null;
  for (let walked = 0; walked < WAYPOINT_LOOKAHEAD; walked += WAYPOINT_STEP) {
    if (distance(pos, dest) <= WAYPOINT_STEP) { if (clearOf(from, dest)) best = dest; break; }
    const dir = flowDirection(blocked, field, pos);
    if (!dir) break;
    pos = { x: pos.x + dir.x * WAYPOINT_STEP, y: pos.y + dir.y * WAYPOINT_STEP };
    if (clearOf(from, pos)) best = pos;
  }
  return best ?? dest;
}

/**
 * 予告の丸から出る先。丸の中心から radius + 余白以上離れた歩けるマスの中心のうち、from から歩いて一番近いもの
 * （飛ぶ仲間は直線の距離）。歩いた距離が同じなら直線で近い方。どこにも出られなければ null
 */
export function escapePoint(grid: Grid, from: Vec2, spell: PendingSpell, flying: boolean): Vec2 | null {
  const field = flying ? null : computeFlowField(grid, from);
  let best: { pos: Vec2; walk: number; line: number } | null = null;
  for (let i = 0; i < grid.walkable.length; i++) {
    if (grid.walkable[i] !== true) continue;
    const pos = cellCenter(grid, i);
    if (distance(pos, spell.pos) < spell.radius + SPELL_ESCAPE_MARGIN) continue;
    const walk = field === null ? 0 : field.dist[i]!;
    if (walk < 0) continue;
    const line = distance(from, pos);
    if (best === null || walk < best.walk || (walk === best.walk && line < best.line)) best = { pos, walk, line };
  }
  return best?.pos ?? null;
}

/** まだ訪れていない加入の村のうち、その仲間がいないもの（先に並んだ方）の中心 */
function pendingVillageCenter(state: BattleState): Vec2 | null {
  for (const v of state.stage.villages) {
    if (v.effect.type !== 'recruit' || state.visited.includes(v.id)) continue;
    const id = v.effect.recruit.unitId;
    const present = state.joined.includes(id)
      || state.units.some((u) => u.side === 'player' && u.defId === id);
    if (present) continue;
    const c = state.grid.cell;
    return { x: (v.col + 0.5) * c, y: (v.row + 0.5) * c };
  }
  return null;
}

/** 最も speed の高い生きている味方（同じなら先に並んだ方） */
function fastestPlayer(state: BattleState): Unit | null {
  let best: Unit | null = null;
  for (const u of state.units) {
    if (u.side !== 'player' || !alive(u)) continue;
    if (best === null || u.speed > best.speed) best = u;
  }
  return best;
}

/** cooldownWas: 行き先の要る技を出した tick の再使用の待ち。次の tick に変わっていれば技が成功した（成功は移動の指示を消す） */
export type MoveMemory = Map<string, { key: string; tick: number; cooldownWas?: number }>;

function nearestOf(from: Vec2, units: Unit[]): Unit | null {
  let best: Unit | null = null;
  let bestD = Infinity;
  for (const e of units) {
    const d = distance(from, e.pos);
    if (d < bestD) { best = e; bestD = d; }
  }
  return best;
}

/** 説得できる相手（persuader が生きている）。persuader の生きている味方（先に並んだ方）と対にして返す */
function persuadePairs(state: BattleState, enemies: Unit[]): { foe: Unit; persuader: Unit }[] {
  const pairs: { foe: Unit; persuader: Unit }[] = [];
  for (const foe of enemies) {
    if (foe.persuasion === null) continue;
    const def = state.stage.persuasions[foe.persuasion];
    if (!def) continue;
    const persuader = state.units.find((u) => u.side === 'player' && alive(u) && u.defId === def.persuader);
    if (persuader) pairs.push({ foe, persuader });
  }
  return pairs;
}

/** dest は move を出すときだけ呼ぶ（ゴールを避ける道の計算が重いため） */
type Target = { key: string; pos: Vec2; dest: () => Vec2 } | null;

/** 人の操作の遅れ（秒）。move は全員を合わせて moveGap 秒に 1 回、必殺技は全員を合わせて skillGap 秒に 1 回まで。0 なら制限なし */
export type BotLag = { moveGap: number; skillGap: number };
/** 測定の標準（依頼者の指定。2026-12-17）。人は 8 人を毎 tick 同時には動かせない */
export const HUMAN_LAG: BotLag = { moveGap: 0.5, skillGap: 1 };
export const NO_LAG: BotLag = { moveGap: 0, skillGap: 0 };
/** 遅れの時計。次に move・必殺技を出してよい戦闘時間（秒）。1 戦に 1 つ */
export type LagClock = {
  nextMoveAt: number;
  nextSkillAt: number;
  /** 直前に技を出した人と、そのときの技のクールダウン・時計。発動しなかった（クールダウンが進まなかった）ら、時計を戻して次の人に回す */
  lastSkill?: { uid: string; cooldownBefore: number; clockBefore: number };
  /** 発動しなかった人を、この戦闘時間（秒）まで技の候補から外す */
  skillSkipUntil?: Map<string, number>;
};

type WantedMove = { prio: number; age: number; cmd: SimCommand; remember: (() => void) | null };

export function botCommands(
  state: BattleState, tick: number, memory: MoveMemory = new Map(), delays: Map<string, number> = new Map(),
  lag: BotLag = NO_LAG, clock: LagClock = { nextMoveAt: 0, nextSkillAt: 0 },
): SimCommand[] {
  const moveLag = lag.moveGap > 0;
  const skillLag = lag.skillGap > 0;
  if (skillLag && clock.lastSkill) {
    const { uid, cooldownBefore, clockBefore } = clock.lastSkill;
    clock.lastSkill = undefined;
    const who = state.units.find((x) => x.uid === uid);
    if (who && who.skillCooldownUntil === cooldownBefore) {
      // 技の効果が出なかった（例: 回復の技で HP の減った味方がいない）。人は発動したか見て次の人へ移るので、時計を戻す
      clock.nextSkillAt = clockBefore;
      (clock.skillSkipUntil ??= new Map()).set(uid, state.time + lag.skillGap);
    }
  }
  // move に遅れがあるときは、出したい move を集め、1 つだけ出す（目標が変わった人を先、次に最後の指示から長い人）
  const wanted: WantedMove[] = [];
  const cmds: SimCommand[] = [];
  const enemies = state.units.filter((u) => u.side === 'enemy' && alive(u));
  const pairs = persuadePairs(state, enemies);
  const persuadable = new Set(pairs.map((p) => p.foe.uid));
  const normal = enemies.filter((e) => !persuadable.has(e.uid));
  const village = pendingVillageCenter(state);
  const visitor = village ? fastestPlayer(state) : null;
  const spawnsLeft = state.wavesSpawned < state.stage.waves.length;
  // ゴールの円を避ける処理は reach のときだけ（survive・annihilate にはゴールが無い）
  const goal = state.stage.victory.type === 'reach' ? state.stage.victory : null;

  const victory = state.stage.victory;
  const boss = victory.type === 'boss' ? enemies.find((e) => e.defId === victory.defId) ?? null : null;
  const spell = state.spell;

  const targetFor = (u: Unit): Target => {
    const toward = (key: string, pos: Vec2): Target => ({
      key,
      pos,
      dest: (): Vec2 => (goal
        ? routeAvoidingGoal(state.grid, u.pos, walkableSafeDest(state.grid, pos, goal), goal)
        : pos),
    });
    if (visitor && u.uid === visitor.uid) return toward('village', village!);
    const mine = pairs.find((p) => p.persuader.uid === u.uid);
    if (mine) return toward(mine.foe.uid, { ...mine.foe.pos });
    // 回復専門の仲間は敵と交戦しないので、敵へ詰めさせると倒れる。HP の割合が一番低い味方（全員満タンなら一番近い味方）に付いて歩かせる
    if (u.attack === 'heal') {
      const mates = state.units.filter((o) => o.side === 'player' && o.uid !== u.uid && alive(o));
      const hurt = mates.filter((o) => o.hp < o.maxHp);
      const mate = hurt.length > 0
        ? hurt.reduce((a, b) => (b.hp / b.maxHp < a.hp / a.maxHp ? b : a))
        : nearestOf(u.pos, mates);
      if (mate) return toward(`heal:${mate.uid}`, { ...mate.pos });
    }
    const foe = boss ?? nearestOf(u.pos, normal) ?? nearestOf(u.pos, enemies);
    if (foe) return toward(foe.uid, { ...foe.pos });
    // 敵が 0 体: reach は湧き残りが無ければゴールへ。survive・annihilate はその場に留まる（出てくる敵を待つ）
    if (spawnsLeft || !goal) return null;
    return { key: 'goal', pos: goal.pos, dest: () => ({ ...goal.pos }) };
  };

  // 予告の丸を横切る（または丸の中で終わる）直線の移動か
  const entersSpell = (from: Vec2, to: Vec2): boolean => (
    spell !== null && distanceToSegment(spell.pos, from, to) <= spell.radius
  );

  const landsInSpell = (u: Unit, dest: Vec2): boolean => {
    if (spell === null || u.skillId === null) return false;
    const to = skillLanding(state.reg, state.grid, u.skillId, u.pos, dest);
    return to !== null && inSpell(spell, to);
  };

  for (const u of state.units) {
    if (u.side !== 'player' || !alive(u)) continue;
    const fleeing = spell !== null && inSpell(spell, u.pos);
    if (fleeing) {
      const key = `spell:${spell.startedAt}`;
      const mem = memory.get(u.uid);
      // 逃げる move は一度出せばよい。止まってしまったとき（goalPos が無い）と、間が空いたときに出し直す
      if (mem?.key !== key || u.goalPos === null || tick - mem.tick >= MOVE_REISSUE_TICKS) {
        const dest = escapePoint(state.grid, u.pos, spell, u.flying);
        if (dest !== null) {
          const cmd: SimCommand = { type: 'move', uid: u.uid, dest };
          const remember = (): void => { memory.set(u.uid, { key, tick }); };
          if (moveLag) wanted.push({ prio: -1, age: mem ? tick - mem.tick : Infinity, cmd, remember });
          else { cmds.push(cmd); remember(); }
        }
      }
    }
    let t = fleeing || state.time < (delays.get(u.uid) ?? 0) ? null : targetFor(u);
    if (t && spell !== null && (inSpell(spell, t.pos) || entersSpell(u.pos, t.dest()))) {
      t = null;
      // 丸が消えたら、60 tick を待たずに出し直す
      memory.delete(u.uid);
    }
    // 移動中の線が丸にかかる。指示した移動は交戦より優先されるので、交戦中でも対処する
    const heading = !fleeing && u.goalPos !== null && entersSpell(u.pos, u.goalPos);
    // 交戦中に move を出すと交戦が解け、再び成立するたびに攻撃のクールダウンが振り出しに戻って攻撃できなくなる。
    // 交戦中は出さない（相手が倒れて交戦が解けたら、次の tick で新しい目標へ出す）
    // 目標が無い（survive・annihilate で敵が 0 体）のに移動中なら、今の位置で止める。goalPos が旧い敵の位置に残ったままだと歩き続ける
    const stopping = heading ? !t || u.engagedWith !== null : !t && u.engagedWith === null;
    if (stopping && !fleeing && u.goalPos !== null && state.time >= (delays.get(u.uid) ?? 0)) {
      const stop: SimCommand = { type: 'move', uid: u.uid, dest: { ...u.pos } };
      if (moveLag) wanted.push({ prio: 0, age: Infinity, cmd: stop, remember: null });
      else cmds.push(stop);
    }
    if (t && u.engagedWith === null) {
      const mem = memory.get(u.uid);
      const nearGoal = goal !== null && t.key !== 'goal' && distance(u.pos, goal.pos) < goal.radius + GOAL_ALERT_MARGIN;
      const keyChanged = !mem || mem.key !== t.key;
      const changed = keyChanged || nearGoal || heading;
      if (changed || tick - mem.tick >= MOVE_REISSUE_TICKS) {
        const key = t.key;
        const cmd: SimCommand = { type: 'move', uid: u.uid, dest: t.dest() };
        const remember = (): void => { memory.set(u.uid, { key, tick }); };
        if (moveLag) wanted.push({ prio: keyChanged || heading ? 0 : 1, age: mem ? tick - mem.tick : Infinity, cmd, remember });
        else { cmds.push(cmd); remember(); }
      }
    }
    if (skillLag && state.time < clock.nextSkillAt) continue;
    if (skillLag && state.time < (clock.skillSkipUntil?.get(u.uid) ?? 0)) continue;
    if (u.skillId !== null && canUseSkill(state, u.uid)) {
      const before = cmds.length;
      if (skillParam(state.reg, u.skillId, 'needsDest', 0) === 1) {
        const target = nearestOf(u.pos, enemies);
        if (target && !(spell !== null && inSpell(spell, target.pos))) {
          // 駆け抜ける・急降下などは目的地へ動くので、move と同じくゴールの円の外へ押し出す。
          // 途中で円を通る向きのときは出さない（敵が残ったままゴールに入って勝つのを防ぐ）
          if (goal) {
            const dest = walkableSafeDest(state.grid, { ...target.pos }, goal);
            if (distanceToSegment(goal.pos, u.pos, dest) >= goal.radius + GOAL_KEEP_OUT_MARGIN && !landsInSpell(u, dest)) {
              cmds.push({ type: 'skill', uid: u.uid, dest });
            }
          } else if (!landsInSpell(u, target.pos)) {
            cmds.push({ type: 'skill', uid: u.uid, dest: { ...target.pos } });
          }
        }
      } else {
        cmds.push({ type: 'skill', uid: u.uid });
      }
      if (skillLag && cmds.length > before) {
        clock.lastSkill = { uid: u.uid, cooldownBefore: u.skillCooldownUntil, clockBefore: clock.nextSkillAt };
        clock.nextSkillAt = state.time + lag.skillGap;
      }
    }
  }
  if (moveLag && wanted.length > 0 && state.time >= clock.nextMoveAt) {
    wanted.sort((a, b) => a.prio - b.prio || b.age - a.age);
    const pick = wanted[0]!;
    cmds.push(pick.cmd);
    pick.remember?.();
    clock.nextMoveAt = state.time + lag.moveGap;
  }
  return cmds;
}

function outcomeOf(state: BattleState, result: BattleOutcome['result'], empty: { total: number; longest: number }): BattleOutcome {
  const finalPlayers = state.units.filter((u) => u.side === 'player');
  const spawnLeft = wavesLeft(state);
  return {
    result,
    seconds: state.time,
    deployed: finalPlayers.length,
    survivors: finalPlayers.filter(alive).length,
    enemiesLeft: state.units.filter((u) => u.side === 'enemy' && alive(u)).length + spawnLeft,
    emptySeconds: empty.total,
    longestEmptySeconds: empty.longest,
    pinched: pinchedCount(state),
    state,
  };
}

/** 勝敗が付く（または時間切れ）まで、毎 tick commands の返すコマンドで進める */
function runLoop(state: BattleState, commands: (tick: number) => SimCommand[]): BattleOutcome {
  let tick = 0;
  const maxTicks = Math.round(BATTLE_TIME_LIMIT / BATTLE_DT);
  let result: BattleOutcome['result'] = 'timeout';
  let emptyTicks = 0;
  let runTicks = 0; // 今続いている敵なしの tick 数
  let longestTicks = 0;
  for (;;) {
    if (state.pendingRecruit !== null) completeRecruit(state);
    if (state.phase === 'victory') { result = 'victory'; break; }
    if (state.phase === 'defeat') { result = 'defeat'; break; }
    if (tick >= maxTicks) break; // 時間でなく tick 数で数える（1/60 の足し算の誤差で 1 tick 多く回さない）
    step(state, commands(tick), BATTLE_DT);
    tick++;
    if (state.units.some((u) => u.side === 'enemy' && alive(u))) {
      runTicks = 0;
    } else {
      emptyTicks++;
      runTicks++;
      if (runTicks > longestTicks) longestTicks = runTicks;
    }
  }
  return outcomeOf(state, result, { total: emptyTicks * BATTLE_DT, longest: longestTicks * BATTLE_DT });
}

/** sortie を渡すと、その編成で出撃する（省略時はゲームの自動の決め方） */
export function runBattle(
  reg: Registry, stage: StageDef, party: PartyProgress, seed: number, sortie?: readonly string[], lag: BotLag = HUMAN_LAG,
): BattleOutcome {
  const state = createBattleState(reg, stage, party, seed, sortie);
  const rng = makeRng(seed);
  const players = state.units.filter((u) => u.side === 'player');
  const spots = players.map((u) => ({ ...u.pos }));
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(nextFloat(rng) * (i + 1));
    [spots[i], spots[j]] = [spots[j]!, spots[i]!];
  }
  const delays = new Map<string, number>();
  players.forEach((u, i) => {
    if (!placeUnit(state, u.uid, spots[i]!)) {
      throw new Error(`開始位置に置けません: ${stage.id} ${u.defId} (${spots[i]!.x}, ${spots[i]!.y})`);
    }
    delays.set(u.uid, nextFloat(rng) * MAX_REACTION_DELAY);
  });
  beginBattle(state);
  const memory: MoveMemory = new Map();
  const clock: LagClock = { nextMoveAt: 0, nextSkillAt: 0 };
  return runLoop(state, (tick) => botCommands(state, tick, memory, delays, lag, clock));
}

/** ピンチの印（pinchShown）が立った味方の数。一撃で倒れた味方は数えない。力押しで危うくならずに勝っていないかを見る目安 */
export function pinchedCount(state: BattleState): number {
  return state.units.filter((u) => u.side === 'player' && u.pinchShown).length;
}
