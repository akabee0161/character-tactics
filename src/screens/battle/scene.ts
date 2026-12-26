import { pickDialogue, pickItemTalk, pickRecruitTalk, pickVillageTalk, visitKey } from '../../core/dialogue';
import { step } from '../../core/sim';
import { talkContextOf } from '../../save/progression';
import { lookupDef, skillParam } from '../../engine/registry';
import type { Registry } from '../../engine/registry';
import { noteAttacks, resetAnim, updateMotion } from '../../render/anim';
import { cancelDash, spawnEffects, syncDisplayedHp, tickEffects } from '../../render/effects';
import { logicalToMap } from '../../render/viewport';
import { simDt } from '../shared/debug';
import { noteFallen, tickFallen, timeScale } from '../shared/fallen';
import { nextInterrupt } from './interrupts';
import type { Interrupt } from './interrupts';
import { BOTTOM_PANEL_Y } from '../shared/layout';
import { mergeLevelUps } from '../shared/levelup';
import { clearSpeech, pushSpeech, tickSpeech } from '../shared/speech';
import type { App } from '../shared/app';
import { goTo } from '../shared/app';
import {
  allyAt, beginMapGesture, cancelMapPointer, endMapPointer, moveMapPointer, portraitAt,
} from '../shared/map-pointer';
import { FIXED_DT } from '../shared/scene';
import type { Scene } from '../shared/scene';
import type { BattleSession } from '../shared/session';
import { startEventTalk, startOutro } from '../talk/scene';
import { drawBattleScreen } from './view';

/** 攻撃モーションの長さ。シートを持たないユニットは null */
function attackDuration(reg: Registry, defId: string): number | null {
  const sheet = lookupDef(reg, defId)?.sprites.map;
  if (!sheet) return null;
  return sheet.attack.frames / sheet.attack.fps;
}

/** 戦闘を止める出来事（レベルアップの札・村の会話・アイテムの会話・加入の会話）へ移る */
function interrupt(app: App, s: BattleSession, it: Interrupt): void {
  // 会話・札のあとに、前のタップで構えた必殺技が勝手に出ないようにする。battle の状態は止まったまま残る
  s.accumulator = 0;
  s.pendingSkill = null;
  s.pointerStart = null;
  s.dragMap = null;
  clearSpeech(s.speech);
  resetAnim(s.anim);
  const { reg } = app;
  const stage = s.battle.stage;
  if (it.kind === 'levelUp') {
    goTo(app, 'levelup');
    return;
  }
  // この戦闘で加わった仲間も話せる。この戦闘で拾ったアイテムも持っている扱い
  const ctx = talkContextOf(reg, app.save, s.battle.joined, s.battle.itemsFound);
  if (it.kind === 'village') {
    startEventTalk(app, pickVillageTalk(reg, stage, it.villageId, it.visitorDefId, ctx), false, visitKey(stage, it.villageId, it.visitorDefId, ctx));
    return;
  }
  if (it.kind === 'item') {
    startEventTalk(app, pickItemTalk(reg, stage, it.itemId, ctx), false);
    return;
  }
  // 村の加入は村人との会話から、説得は加入の会話だけ
  const pending = s.battle.pendingRecruit!;
  const at = pending.village;
  if (at === null) startEventTalk(app, pickRecruitTalk(reg, pending.recruit, ctx), true);
  else {
    startEventTalk(
      app, pickVillageTalk(reg, stage, at.villageId, at.visitorDefId, ctx), true, visitKey(stage, at.villageId, at.visitorDefId, ctx),
    );
  }
}

/** 戦いが終わったときの後始末。進んでいたマップの操作を捨てる（次の画面に持ち越さない） */
function endBattle(s: BattleSession): void {
  s.pointerStart = null;
  s.dragMap = null;
}

/**
 * 戦闘。固定の dt で sim を進め、出来事（演出・倒れた仲間・攻撃のコマ・セリフ・レベルアップ）を拾う。
 * レベルアップ・村・加入が起きたら戦闘を止めてその画面へ。勝てば終わりの会話、負ければ負けの画面へ。
 * ?debug の一時停止・コマ送り・スローは、この画面でだけ効く
 */
export const battleScene: Scene = {
  update(app, realDt) {
    const s = app.session;
    if (!s) return;
    const { debug, debugClock } = app.services;
    const base = debug ? simDt(debugClock, realDt, FIXED_DT) : realDt;
    // 仲間が倒れた間は画面の時間をゆっくりにする（帯の長さは実時間で数える）
    // 一時停止中のコマ送り（1 入力 = 1 歩）にはゆっくりを掛けない
    const stepping = debug && debugClock.paused;
    const dt = stepping ? base : base * timeScale(s.fallen);
    const battle = s.battle;
    tickEffects(s.effects, dt);
    syncDisplayedHp(s.effects, battle.units, dt);
    tickSpeech(s.speech, dt);
    tickFallen(s.fallen, realDt);

    s.accumulator += dt;
    let it: Interrupt | null = null;
    while (s.accumulator >= FIXED_DT) {
      s.accumulator -= FIXED_DT;
      const batch = s.commands.splice(0, s.commands.length);
      step(battle, batch, FIXED_DT);
      spawnEffects(s.effects, battle.events);
      noteFallen(s.fallen, battle.reg, battle.events);
      noteAttacks(s.anim, battle.events, battle.time, (defId) => attackDuration(app.reg, defId));
      pushSpeech(s.speech, pickDialogue(battle.reg, battle.events));
      s.levelUps = mergeLevelUps(s.levelUps, battle.events);
      // 村の会話・加入の会話・レベルアップの札の間は戦闘を止める（先に出す順は nextInterrupt）
      // 負けが決まった tick は止めず、そのまま負けの画面へ進む
      it = battle.phase === 'defeat' ? null : nextInterrupt(battle.events, s.levelUps, battle.pendingRecruit);
      if (it !== null) break;
    }
    if (it !== null) {
      interrupt(app, s, it);
      return;
    }
    updateMotion(s.anim, battle.units, battle.time);

    if (battle.phase === 'defeat') {
      endBattle(s);
      goTo(app, 'defeat');
    } else if (battle.phase === 'victory') {
      endBattle(s);
      startOutro(app);
    }
  },

  draw(app, ctx, images) {
    if (app.session) drawBattleScreen(app, app.session, ctx, images);
  },

  pointerDown(app, ev) {
    const s = app.session;
    if (!s) return;
    const { p } = ev;
    if (s.pendingSkill) {
      // 行き先を選ぶ必殺技を構えている。押した所へ出す
      s.pointerStart = null;
      s.commands.push({ type: 'skill', uid: s.pendingSkill, dest: logicalToMap(p) });
      s.pendingSkill = null;
      return;
    }
    if (s.pointerStart !== null) return; // 別の指のジェスチャが進行中は新しいジェスチャを始めない
    const portrait = portraitAt(s, p);
    if (portrait) {
      const unit = portrait.unit;
      if (!unit) return;
      // 顔の枠のタップは「選択して必殺技を出す」。選択の解除はマップ上の再タップで行う
      s.selected = unit.uid;
      if (unit.skillId === null || s.battle.time < unit.skillCooldownUntil) return;
      if (skillParam(app.reg, unit.skillId, 'needsDest', 0) === 1) s.pendingSkill = unit.uid;
      else s.commands.push({ type: 'skill', uid: unit.uid });
      return;
    }
    // 下パネルのタップはマップ操作に落とさない。マップの外を移動先に解釈させない
    if (p.y >= BOTTOM_PANEL_Y) return;
    const startMap = logicalToMap(p);
    beginMapGesture(app, s, ev, startMap, allyAt(app.reg, s, startMap));
  },

  pointerMove(app, ev) {
    if (app.session) moveMapPointer(app.session, ev);
  },

  pointerUp(app, ev) {
    const s = app.session;
    if (!s) return;
    const g = endMapPointer(s, ev);
    if (g === null) return;
    if (g.type === 'select') s.selected = g.uid;
    else if (g.type === 'deselect') s.selected = null;
    else if (g.type === 'moveUnit') {
      s.commands.push({ type: 'move', uid: g.uid, dest: g.dest });
      cancelDash(s.effects, g.uid);
    }
  },

  pointerCancel(app, ev) {
    if (app.session) cancelMapPointer(app.session, ev);
  },
};
