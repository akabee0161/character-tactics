import { AI_BEHAVIORS } from './ai';
import { pickCloseTarget } from './autoclose';
import { bondSupporters } from './bonds';
import { effectiveInterval, hasThreatWithinMelee, nearestWithin } from './combat';
import { MIN_SEPARATION, RANGE_EPS } from './constants';
import { applyDamage } from './damage';
import {
  cellIndexAt, clampToMap, computeFlowField, distance, flowDirection, hasClearPath, isFullSpeedLine, resolveMoveDest,
  slideStep, speedAt,
} from './field';
import { updateItems, updatePersuasions, updateVillages } from './events';
import { fieldToStatic, fieldToUnit } from './fields';
import { cleanupRetired } from './retire';
import { awardXpForEvents } from './growth';
import { updateObjectives } from './objectives';
import { spawnProjectile, updateProjectiles } from './projectiles';
import { inSpell, updateSpell } from './spell';
import { separatedStep } from './separation';
import { skillParam } from '../engine/registry';
import { HIKITSUKERU_RANGE, useSkill } from './skills';
import { dueWaves, spawnPos } from './spawns';
import { makeEnemyUnit } from './state';
import type { BattleState, FlowField, HitSource, Unit, Vec2 } from './types';

/** 攻撃を出す時点の攻撃力。村の攻撃力アップ（ステージの間だけ）とはげますの間の加算を含む */
export function attackPower(u: Unit, time: number): number {
  return u.power + u.stagePower + (time < u.cheerUntil ? u.cheerPower : 0);
}

export function playerUnits(state: BattleState): Unit[] {
  return state.units.filter((u) => u.side === 'player' && !u.retired);
}

export function hostilesOf(state: BattleState, self: Unit): Unit[] {
  // hp <= 0 は resolveRemoval がまだ retired にしていない、同じ tick で倒れた直後の状態。
  // これを含めると、死んだ直後の敵がまだ近接脅威や AI の標的として扱われてしまう
  return state.units.filter((u) => u.side !== self.side && !u.retired && u.hp > 0);
}

export function unitByUid(state: BattleState, uid: string): Unit | undefined {
  return state.units.find((u) => u.uid === uid);
}

export type SimCommand =
  | { type: 'move'; uid: string; dest: Vec2 }
  | { type: 'skill'; uid: string; dest?: Vec2 };

function updateAi(state: BattleState): void {
  for (const u of state.units) {
    if (u.retired || u.controller !== 'ai' || u.ai === null) continue;
    const behavior = AI_BEHAVIORS[u.ai.def.kind];
    if (!behavior) continue;
    const decision = behavior({ self: u, hostiles: hostilesOf(state, u), grid: state.grid });
    // chase へ入った瞬間だけ時刻を打つ。追い続けているあいだ更新すると印が消えない
    if (decision.mode === 'chase') {
      if (u.ai.mode !== 'chase') u.ai.spottedAt = state.time;
    } else {
      u.ai.spottedAt = null;
    }
    if (decision.mode === 'chase') u.ai.alerted = true;
    u.ai.mode = decision.mode;
    u.ai.targetUid = decision.targetUid;
    u.goalPos = decision.goal;
  }
}

/** 引きつけている味方が範囲にいる敵は、その味方（複数なら最寄り）を追う。AI の選び方より優先する */
function applyTaunts(state: BattleState): void {
  const range = skillParam(state.reg, 'hikitsukeru', 'range', HIKITSUKERU_RANGE);
  const taunters = playerUnits(state).filter((p) => p.hp > 0 && p.tauntUntil > state.time);
  if (taunters.length === 0) return;
  for (const u of state.units) {
    if (u.retired || u.hp <= 0 || u.side !== 'enemy' || u.controller !== 'ai' || u.ai === null) continue;
    if (u.ai.def.kind === 'static') continue;
    const target = nearestWithin(u.pos, taunters, range);
    if (!target) continue;
    if (u.ai.mode !== 'chase') u.ai.spottedAt = state.time;
    u.ai.alerted = true;
    u.ai.mode = 'chase';
    u.ai.targetUid = target.uid;
    u.goalPos = { ...target.pos };
  }
}

/** 波。出た敵は aggressive 固定でプレイヤーを追う */
function runSpawns(state: BattleState): void {
  for (const index of dueWaves(state.stage.waves, state.wavesSpawned, state.time)) {
    state.wavesSpawned = index + 1;
    for (const e of state.stage.waves[index]!.enemies) {
      const unit = makeEnemyUnit(
        state.reg, `e${state.nextEnemyUid++}`, e.defId, spawnPos(state, e.pos),
        { kind: 'aggressive' }, state.stage.enemyLevel,
      );
      state.units.push(unit);
      state.events.push({
        type: 'enemySpawned', uid: unit.uid, defId: unit.defId, pos: { ...unit.pos },
      });
    }
  }
}

export function step(state: BattleState, commands: SimCommand[], dt: number): void {
  state.events = [];
  // 加わる会話の間は戦闘を止める
  if (state.pendingRecruit !== null) return;
  if (state.phase !== 'battle') return;

  state.time += dt;
  runSpawns(state);

  const movedThisTick = applyCommands(state, commands);
  updateAi(state);
  applyTaunts(state);
  updateEngagements(state, movedThisTick);
  updateAutoClose(state);
  moveUnits(state, dt);
  // 発射で追加された飛翔体は次の tick まで進めない。同じ tick で着弾させると、
  // 至近距離で撃ったときに飛翔体が1フレームも描画されないままダメージが入る
  updateProjectiles(state, dt);
  resolveAttacks(state, dt);
  updateSpell(state);
  resolveRemoval(state);
  updatePersuasions(state);
  updateVillages(state);
  updateItems(state);
  awardXpForEvents(state);
  // 加入の会話が立った tick では勝敗を決めない（会話の後の tick で決める）
  if (state.pendingRecruit === null) updateObjectives(state);
}

function applyCommands(state: BattleState, commands: SimCommand[]): Set<string> {
  const movedThisTick = new Set<string>();
  for (const cmd of commands) {
    const u = unitByUid(state, cmd.uid);
    if (!u || u.retired || u.side !== 'player') continue;

    if (cmd.type === 'move') {
      // 歩けない場所（マップの外を含む）は、たどり着けるうちで最も近いマスへ置き換える
      // 飛行は歩けないマスを気にせず、マップの内側に収めるだけ
      const dest = u.flying ? clampToMap(state.grid, cmd.dest) : resolveMoveDest(state.grid, u.pos, cmd.dest);
      if (dest === null) continue;
      u.goalField = u.flying ? null : computeFlowField(state.grid, dest);
      u.goalPos = dest;
      u.engagedWith = null;
      movedThisTick.add(u.uid);
    } else {
      useSkill(state, cmd.uid, cmd.dest);
    }
  }
  return movedThisTick;
}

function updateEngagements(state: BattleState, movedThisTick: Set<string>): void {
  const byUid = new Map(state.units.map((u) => [u.uid, u]));

  // 解除
  for (const u of state.units) {
    if (u.retired) { u.engagedWith = null; continue; }
    if (u.engagedWith === null) continue;
    const target = byUid.get(u.engagedWith);
    if (!target || target.retired || distance(u.pos, target.pos) > u.range + RANGE_EPS) u.engagedWith = null;
  }

  // 交戦相手は、すでにほかのユニットが交戦している相手でも選べる（何人でも同じ相手を攻撃できる）
  // 成立。直前の move コマンドで交戦を解いたユニットは、その tick では再成立させない
  // （まだ位置が動く前なので、そのままだと即座に再交戦してしまう）
  for (const u of state.units) {
    if (u.retired || !u.combat || u.attack === 'heal' || u.engagedWith !== null || movedThisTick.has(u.uid)) continue;
    const target = nearestWithin(u.pos, hostilesOf(state, u), u.range + RANGE_EPS);
    if (!target) continue;

    u.engagedWith = target.uid;
    // 交戦成立の直後は攻撃していないので、1 攻撃間隔ぶんのクールダウンを与える
    u.attackCooldown = effectiveInterval(
      u.attackInterval, u.attack, hasThreatWithinMelee(u.pos, hostilesOf(state, u)),
    );
    const firstMeeting = !u.seenDefIds.includes(target.kindId);
    if (firstMeeting) u.seenDefIds.push(target.kindId);
    state.events.push({
      type: 'engage', uid: u.uid, defId: u.defId, targetUid: target.uid, targetDefId: target.kindId, firstMeeting,
    });
  }
}

/** 近接の味方が詰め寄る相手を、毎 tick 選び直す。条件から外れたら（指示・交戦・相手が遠い）null になる */
function updateAutoClose(state: BattleState): void {
  for (const u of state.units) {
    u.closingOn = pickCloseTarget(u, hostilesOf(state, u), state.grid)?.uid ?? null;
  }
}

/**
 * そのユニットが今つかうフローフィールド。
 * 追跡中は相手の位置（相手がセルを移ったときだけ再計算）、それ以外は動かないゴール。
 */
function fieldFor(state: BattleState, u: Unit): FlowField | null {
  if (u.controller === 'player') return u.goalField;
  if (u.ai === null) return null;
  if (u.ai.targetUid !== null) {
    const target = unitByUid(state, u.ai.targetUid);
    if (target && !target.retired) return fieldToUnit(state.fields, state.grid, target);
  }
  return u.goalPos ? fieldToStatic(state.fields, state.grid, u.goalPos) : null;
}

/** いるマスの速さの倍率。飛行は地面を踏まないので 1 */
function speedMultiplier(state: BattleState, u: Unit): number {
  return u.flying ? 1 : speedAt(state.grid, u.pos);
}

/** 動いた量がこれ未満なら、ふさがれて動けなかったとみなす */
const BLOCKED_EPS = 1e-3;

type StepResult = 'moved' | 'adjusted' | 'blocked';

/**
 * next へ動く。敵対ユニットに MIN_SEPARATION より近づくぶんは separatedStep で補正し、
 * 足元の箱が通れないマスにかかるぶんは slideStep で補正する（壁に沿ってすべる）。
 * moved: next にそのまま着いた / adjusted: 補正して動いた / blocked: 動けなかった
 */
function stepTo(state: BattleState, u: Unit, next: Vec2): StepResult {
  const separated = separatedStep(u.pos, next, hostilesOf(state, u).map((h) => h.pos), MIN_SEPARATION);
  const p = u.flying ? clampToMap(state.grid, separated) : slideStep(state.grid, u.pos, separated);
  if (p.x === next.x && p.y === next.y) {
    u.pos = p;
    return 'moved';
  }
  if (distance(u.pos, p) < BLOCKED_EPS) {
    // ほぼ動けないときも、押し戻した位置へは寄せる。寄せないと、相手との最小距離（= 近接の射程）のわずか外（浮動小数の誤差ぶん）で止まったまま、
    // 交戦が成立せず双方が動かない膠着になる（stage3 のボットで 900 秒の時間切れが出た）
    u.pos = p;
    return 'blocked';
  }
  u.pos = p;
  return 'adjusted';
}

/** 自分で指示された移動の目的地を消す。追跡中の AI は相手が動くので消さない */
function clearOrderedGoal(u: Unit): void {
  if (u.controller !== 'player') return;
  u.goalPos = null;
  u.goalField = null;
}

/**
 * 指示された目的地が、すでに接触している敵の最小距離の内側にあるか。
 * 足元アンカーのスプライトは敵の胴体をタップすると目的地が敵の最小距離circleの内側（向こう側）を
 * 指してしまう。すでに接触しているなら、そこから先へすべって回り込ませず、指示移動を終える
 */
function isGoalInsideContactedHostile(state: BattleState, u: Unit, goal: Vec2): boolean {
  return hostilesOf(state, u).some((h) => (
    distance(h.pos, goal) < MIN_SEPARATION && distance(u.pos, h.pos) <= MIN_SEPARATION + RANGE_EPS
  ));
}

function moveTowardGoal(state: BattleState, u: Unit, dt: number): void {
  const goal = u.goalPos;
  if (!goal) return;

  if (u.controller === 'player' && isGoalInsideContactedHostile(state, u, goal)) {
    clearOrderedGoal(u);
    return;
  }

  const remaining = distance(u.pos, goal);
  const stepLen = u.speed * speedMultiplier(state, u) * dt;
  if (remaining <= stepLen) {
    // 着いたか、敵にふさがれて着けないなら指示は終わり。すべって回り込み中なら続ける
    if (stepTo(state, u, goal) !== 'adjusted') clearOrderedGoal(u);
    return;
  }

  // 目的地まで足元の箱ごと直進でき、線が森（速さの倍率が 1 でないマス）を通らないなら、
  // フローフィールドを使わず直行する。森を通るなら、回った方が早いかをフローフィールドに任せる。
  // 目的地と同じマスにいるときも直行する。フローフィールドは同じマスの中では向きを出せず（距離0）、
  // 指示が黙って消えてしまう。壁にかかるぶんは stepTo の slideStep が横すべりで吸収する
  const direct = u.flying || (hasClearPath(state.grid, u.pos, goal) && isFullSpeedLine(state.grid, u.pos, goal))
    || cellIndexAt(state.grid, u.pos) === cellIndexAt(state.grid, goal);
  const dir = direct
    ? { x: (goal.x - u.pos.x) / remaining, y: (goal.y - u.pos.y) / remaining }
    : (() => {
        const field = fieldFor(state, u);
        return field ? flowDirection(state.grid, field, u.pos) : null;
      })();

  if (!dir) {
    clearOrderedGoal(u);
    return;
  }
  const next = { x: u.pos.x + dir.x * stepLen, y: u.pos.y + dir.y * stepLen };
  // 敵に行く手を完全にふさがれたら、指示された移動はそこで終える
  if (stepTo(state, u, next) === 'blocked') clearOrderedGoal(u);
}

/**
 * プレイヤーが出した移動指示は交戦より優先する。
 * 指示した移動が途中で勝手に止まると、プレイヤーの意図が黙って消える。
 * 攻撃は交戦しているかぎり続くので、歩きながら撃つ形になる
 */
function hasOrderedMove(u: Unit): boolean {
  return u.controller === 'player' && u.goalPos !== null;
}

/** 詰め寄り。相手の位置へ直進し、最小距離で止まる（そこで次の tick に交戦が成立する） */
function closeIn(state: BattleState, u: Unit, dt: number): void {
  const target = u.closingOn === null ? undefined : unitByUid(state, u.closingOn);
  if (!target) return;
  const d = distance(u.pos, target.pos);
  if (d === 0) return;
  const stepLen = Math.min(u.speed * speedMultiplier(state, u) * dt, d);
  const before = u.pos;
  stepTo(state, u, {
    x: u.pos.x + ((target.pos.x - u.pos.x) / d) * stepLen,
    y: u.pos.y + ((target.pos.y - u.pos.y) / d) * stepLen,
  });
  // 逃がした仲間が、詰め寄りで予告の丸へ自分から戻らないようにする
  if (state.spell !== null && !inSpell(state.spell, before) && inSpell(state.spell, u.pos)) u.pos = before;
}

function moveUnits(state: BattleState, dt: number): void {
  for (const u of state.units) {
    if (u.retired) continue;
    if (u.closingOn !== null) {
      closeIn(state, u, dt);
      continue;
    }
    if (u.engagedWith !== null && !hasOrderedMove(u)) continue;
    moveTowardGoal(state, u, dt);
  }
}

/** 近接はその場でダメージ、弓と魔法は飛翔体を出す */
function deliver(state: BattleState, source: HitSource, target: Unit): void {
  if (source.attack === 'melee') applyDamage(state, source, target);
  else spawnProjectile(state, source, target);
}

/** 振りかぶりが終わった攻撃を出す。相手が倒れていたら捨てる。射程は判定し直さない（空振りは作らない） */
function resolvePendingHit(state: BattleState, u: Unit, byUid: Map<string, Unit>): void {
  const pending = u.pendingHit;
  if (pending === null || state.time < pending.at) return;
  u.pendingHit = null;
  const target = byUid.get(pending.targetUid);
  if (!target || target.retired || target.hp <= 0) return;
  // 飛翔体は発射地点から出る。振りかぶり中に歩いた分だけ、攻撃を出した時点の位置は
  // ずれているので、発動する今の位置に差し替える（近接は位置を使わないので影響しない）
  const source = pending.source.attack === 'melee'
    ? pending.source
    : { ...pending.source, pos: { ...u.pos } };
  deliver(state, source, target);
}

/**
 * heal のユニットが回復する相手。射程内の生きている味方（自分を含む）のうち、HP が減っていて、
 * HP の割合が一番低い者。同じ割合なら state.units の先の者。減っている者がいなければ null
 */
export function healTarget(state: BattleState, self: Unit): Unit | null {
  let best: Unit | null = null;
  for (const o of state.units) {
    if (o.side !== self.side || o.retired || o.hp <= 0 || o.hp >= o.maxHp) continue;
    if (distance(self.pos, o.pos) > self.range + RANGE_EPS) continue;
    if (best === null || o.hp / o.maxHp < best.hp / best.maxHp) best = o;
  }
  return best;
}

/**
 * heal のユニットの通常の攻撃。敵とは交戦せず、攻撃の間隔ごとに healTarget を攻撃の時点の攻撃力だけ回復する
 * （倍率は掛けない。守備・魔法防御は引かない）。相手がいなければ待ちを使わず、次の tick にまた探す。
 * 振りかぶりは待たず、attack と heal のイベントを同じ tick に出す。絆の支援は出さない
 */
function resolveHealAttack(state: BattleState, u: Unit): void {
  if (u.attackCooldown > 0) return;
  const target = healTarget(state, u);
  if (!target) return;
  u.attackCooldown = effectiveInterval(u.attackInterval, u.attack, hasThreatWithinMelee(u.pos, hostilesOf(state, u)));
  state.events.push({ type: 'attack', uid: u.uid, defId: u.defId, pos: { ...u.pos }, targetPos: { ...target.pos } });
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + attackPower(u, state.time));
  const healed = target.hp - before;
  if (healed > 0) {
    state.events.push({
      type: 'heal', targetPos: { ...target.pos }, amount: healed,
      sourceUid: u.uid, sourceDefId: u.defId, sourcePos: { ...u.pos },
    });
  }
}

function resolveAttacks(state: BattleState, dt: number): void {
  const byUid = new Map(state.units.map((u) => [u.uid, u]));

  for (const u of state.units) {
    // hp <= 0 は resolveRemoval がまだ retired にしていない状態。飛翔体の着弾を
    // resolveAttacks の前に処理するようにしたため、着弾で倒れたユニットが同じ
    // tick でまだ反撃できてしまう。retired と合わせて hp も見て弾く
    if (u.retired || u.hp <= 0) {
      // 振りかぶり中に倒れたら、その攻撃は出ない
      u.pendingHit = null;
      continue;
    }
    u.attackCooldown -= dt;
    resolvePendingHit(state, u, byUid);
    if (u.attack === 'heal') {
      if (u.combat) resolveHealAttack(state, u);
      continue;
    }
    if (!u.combat || u.engagedWith === null) continue;
    const target = byUid.get(u.engagedWith);
    if (!target || target.retired || target.hp <= 0) continue;

    const hostiles = hostilesOf(state, u);
    const interval = effectiveInterval(u.attackInterval, u.attack, hasThreatWithinMelee(u.pos, hostiles));
    if (u.attackCooldown > 0) continue;

    // 絆は味方どうしの支援なので、同じ side の生存ユニットだけを見る。
    // hp <= 0 の味方は resolveRemoval 前でも支援者に含めない
    const allies = state.units.filter((o) => o.side === u.side && o.hp > 0);
    const supporters = bondSupporters(state.reg, u.uid, u.defId, u.pos, allies.map((o) => ({
      id: o.defId, pos: o.pos, retired: o.retired, uid: o.uid,
    })));
    let bonus = 0;
    for (const s of supporters) bonus += s.bonus;
    if (supporters.length > 0) {
      state.events.push({
        type: 'bondSupport', targetUid: u.uid, targetDefId: u.defId,
        supporterUids: supporters.map((s) => s.uid), pos: { ...u.pos },
      });
    }

    const source: HitSource = {
      uid: u.uid, defId: u.defId, attack: u.attack, pos: { ...u.pos },
      neraiuchi: u.neraiuchiArmed, power: attackPower(u, state.time), bondBonus: bonus,
      ignoresGuard: u.ignoresGuard,
    };
    u.neraiuchiArmed = false;
    u.attackCooldown = interval;

    // 攻撃モーションの起点。近接も飛翔体もここを通る。必殺技は出さない
    state.events.push({
      type: 'attack', uid: u.uid, defId: u.defId,
      pos: { ...u.pos }, targetPos: { ...target.pos },
    });

    // ダメージと飛翔体は、攻撃モーションの最後のコマ（振り下ろし）に合わせて出す
    if (u.windup <= 0) deliver(state, source, target);
    else u.pendingHit = { targetUid: target.uid, source, at: state.time + u.windup };
  }
}

function resolveRemoval(state: BattleState): void {
  for (const u of state.units) {
    if (u.retired) continue;
    const byUid = u.lastHitBy;
    const byDefId = byUid === null ? null : (unitByUid(state, byUid)?.defId ?? null);

    if (u.side === 'enemy') {
      const def = state.reg.enemies.get(u.defId);
      if (def?.fleeAtHpRatio != null && u.hp > 0 && u.hp / u.maxHp < def.fleeAtHpRatio) {
        u.retired = true;
        state.events.push({ type: 'unitFled', uid: u.uid, defId: u.defId, byUid, byDefId });
      } else if (u.hp <= 0) {
        u.hp = 0;
        u.retired = true;
        state.events.push({
          type: 'unitDefeated', uid: u.uid, defId: u.defId, byUid, byDefId, pos: { ...u.pos },
        });
      }
    } else if (u.hp <= 0) {
      u.hp = 0;
      u.retired = true;
      state.events.push({ type: 'unitRetired', uid: u.uid, defId: u.defId });
    }

    if (u.retired) cleanupRetired(state, u);
  }
}

