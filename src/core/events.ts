import type { VillageDef } from '../engine/schema/stage-events';
import { itemPos } from '../engine/schema/stage-items';
import type { StageItemDef } from '../engine/schema/stage-items';
import { ITEM_RANGE, MAX_PARTY, PERSUADE_RANGE, VISIT_MARGIN } from './constants';
import { distance, resolveMoveDest } from './field';
import { retireUnit } from './retire';
import { makeUnit } from './state';
import { awardXp } from './growth';
import type { BattleState, Unit, Vec2 } from './types';

/** 一度きりのごほうびをもう受け取っているときの村の文 */
export const VILLAGE_DONE_TEXT = '村の人が手をふっている';

/** 村のマスの四角を VISIT_MARGIN 広げた中に pos があるか */
export function isVisiting(cell: number, pos: Vec2, v: VillageDef): boolean {
  const left = v.col * cell - VISIT_MARGIN;
  const top = v.row * cell - VISIT_MARGIN;
  const right = (v.col + 1) * cell + VISIT_MARGIN;
  const bottom = (v.row + 1) * cell + VISIT_MARGIN;
  return pos.x >= left && pos.x <= right && pos.y >= top && pos.y <= bottom;
}

/** 一度きりのごほうびの印（セーブの claimed に入る） */
export function rewardKey(stageId: string, villageId: string): string {
  return `${stageId}/${villageId}`;
}

function applyVillage(state: BattleState, u: Unit, v: VillageDef): void {
  const key = rewardKey(state.stage.id, v.id);
  const effect = v.effect;
  const taken = state.claimed.includes(key) || state.claimedBefore.has(key);
  // 文が無い村（加入の村で text なし）は、初回に文を出さない。受け取り済みのときだけ VILLAGE_DONE_TEXT
  let text: string | null = v.text;
  // 戦闘を止める会話にするか。受け取り済みの文を出すときは止めない（本文の文字ではなく受領の状態で決める）
  let fresh = true;

  switch (effect.type) {
    case 'talk':
      break;
    case 'heal':
      for (const p of state.units) {
        if (p.side === 'player' && !p.retired && p.hp > 0) p.hp = p.maxHp;
      }
      break;
    case 'powerUp':
      u.stagePower += effect.amount;
      break;
    case 'xp':
      if (taken) { text = VILLAGE_DONE_TEXT; fresh = false; break; }
      awardXp(state, u, effect.amount);
      state.claimed.push(key);
      break;
    case 'stat':
      if (taken) { text = VILLAGE_DONE_TEXT; fresh = false; break; }
      u.statBonus[effect.stat] += effect.amount;
      u[effect.stat] += effect.amount;
      if (effect.stat === 'maxHp') u.hp += effect.amount;
      state.claimed.push(key);
      break;
    case 'recruit': {
      const id = effect.recruit.unitId;
      const present = state.joined.includes(id) || state.membersBefore.has(id) || state.units.some((p) => p.side === 'player' && p.defId === id);
      if (!present && state.pendingRecruit === null) {
        const pos = resolveMoveDest(state.grid, u.pos, { x: u.pos.x + 24, y: u.pos.y }) ?? u.pos;
        state.pendingRecruit = {
          recruit: effect.recruit, pos: { ...pos }, foeUid: null,
          village: { villageId: v.id, visitorDefId: u.defId },
        };
        return;
      }
      // すでに仲間のとき。止めずに、セリフ欄に 1 行だけ出す（加入の村は text を書けないので、受け取り済みの文）
      state.events.push({
        type: 'villageVisited', uid: u.uid, defId: u.defId, villageId: v.id, text: text ?? VILLAGE_DONE_TEXT, fresh: false,
      });
      return;
    }
  }
  if (text === null) return;
  state.events.push({ type: 'villageVisited', uid: u.uid, defId: u.defId, villageId: v.id, text, fresh });
}

/** 生きている味方を state.units の順に見て、まだ訪れていない村に着いた最初の 1 人に効果を出す。1 tick に 1 つまで（重なると片方の会話が出ない） */
export function updateVillages(state: BattleState): void {
  for (const v of state.stage.villages) {
    if (state.visited.includes(v.id)) continue;
    // 加入の会話が始まっている間は、加入の村を訪れ済みにしない（会話が終わった tick に改めて始める）
    if (v.effect.type === 'recruit' && state.pendingRecruit !== null) continue;
    const visitor = state.units.find(
      (u) => u.side === 'player' && !u.retired && u.hp > 0 && isVisiting(state.grid.cell, u.pos, v),
    );
    if (!visitor) continue;
    state.visited.push(v.id);
    applyVillage(state, visitor, v);
    return;
  }
}

/** まだ戦場にあるアイテム（前から持っている物・もう拾った物は無い） */
export function itemsOnField(state: BattleState): StageItemDef[] {
  return state.stage.items.filter((i) => !state.itemsBefore.has(i.id) && !state.itemsFound.includes(i.id));
}

/** 仲間が触れていて、まだ拾っていないアイテムと、触れている仲間。無ければ null */
export function itemInReach(state: BattleState): { item: StageItemDef; finder: Unit } | null {
  for (const item of itemsOnField(state)) {
    const at = itemPos(item, state.grid.cell);
    const finder = state.units.find(
      (u) => u.side === 'player' && !u.retired && u.hp > 0 && distance(u.pos, at) <= ITEM_RANGE,
    );
    if (finder) return { item, finder };
  }
  return null;
}

/**
 * 近づいた仲間がアイテムを拾う。1 tick に 1 つまで。
 * 村の会話・加入の会話が出る tick では拾わない（出来事は 1 tick で消えるので、重なると拾った会話が出ない）
 */
export function updateItems(state: BattleState): void {
  if (state.pendingRecruit !== null || state.events.some((e) => e.type === 'villageVisited')) return;
  const hit = itemInReach(state);
  if (hit === null) return;
  state.itemsFound.push(hit.item.id);
  state.events.push({ type: 'itemFound', uid: hit.finder.uid, defId: hit.finder.defId, itemId: hit.item.id });
}

/**
 * 説得の相手（生きている）に、決められた仲間が PERSUADE_RANGE 以内へ入ったら加入の会話を始める。
 * 1 tick に 1 つまで。すでに加入の会話があれば何もしない
 */
export function updatePersuasions(state: BattleState): void {
  if (state.pendingRecruit !== null) return;
  for (const foe of state.units) {
    if (foe.side !== 'enemy' || foe.persuasion === null || foe.retired || foe.hp <= 0) continue;
    const def = state.stage.persuasions[foe.persuasion];
    if (!def) continue;
    const near = state.units.some(
      (u) => u.side === 'player' && !u.retired && u.hp > 0 && u.defId === def.persuader
        && distance(u.pos, foe.pos) <= PERSUADE_RANGE,
    );
    if (!near) continue;
    state.pendingRecruit = { recruit: def, pos: { ...foe.pos }, foeUid: foe.uid, village: null };
    return;
  }
}

/**
 * 加入の会話が終わったあとに呼ぶ。説得の相手を（倒れた扱いにせず）取り除き、新しい味方を足す。
 * すでに MAX_PARTY 人いれば場には足さず、加入の記録（joined と benchedRecruits）だけ残して null
 */
export function completeRecruit(state: BattleState): Unit | null {
  const pending = state.pendingRecruit;
  if (pending === null) return null;
  state.pendingRecruit = null;
  if (pending.foeUid !== null) {
    const foe = state.units.find((u) => u.uid === pending.foeUid);
    if (foe) retireUnit(state, foe);
  }
  // 倒れた味方も数える。下の段の枠は倒れた人も含めた先頭 MAX_PARTY 人なので、数えないと枠の外に出てしまう
  const allies = state.units.filter((u) => u.side === 'player').length;
  if (allies >= MAX_PARTY) {
    state.joined.push(pending.recruit.unitId);
    state.benchedRecruits.push({ defId: pending.recruit.unitId, level: pending.recruit.level });
    return null;
  }
  const unit = makeUnit({
    uid: `p${state.nextPlayerUid++}`, def: state.reg.units.get(pending.recruit.unitId)!, side: 'player',
    controller: 'player', pos: { ...pending.pos }, level: pending.recruit.level, xp: 0, ai: null,
    hpScale: state.reg.growth.hpScale,
  });
  state.units.push(unit);
  state.joined.push(pending.recruit.unitId);
  return unit;
}
