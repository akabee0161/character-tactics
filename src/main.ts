import { imageUrls, loadRegistry } from './engine/loader';
import { allLoaded, makeImageCache } from './render/images';
import { setClock } from './render/clock';
import { parseShotMode } from './dev/shot-mode';
import { lookupDef, skillParam } from './engine/registry';
import { completeRecruit } from './core/events';
import { MAX_PARTY } from './core/constants';
import {
  pickDialogue, pickRecruitTalk, pickStageOutro, pickVillageTalk,
} from './core/dialogue';
import { SKILL_EFFECT_IDS } from './core/skills';
import { beginBattle, canPlaceAt, placeUnit, rebuildForSortie, statsForLevel } from './core/state';
import { canChooseSortie, sortieCandidates, sortieProgress } from './core/sortie';
import { playerUnits, step } from './core/sim';
import { UNIT_R, drawBattle, drawDebugOverlay, drawDragPreview } from './render/draw';
import { bodyCenter } from './render/sprites';
import { resolveMoveDest } from './core/field';
import { cancelDash, spawnEffects, syncDisplayedHp, tickEffects } from './render/effects';
import { noteAttacks, resetAnim, updateMotion } from './render/anim';
import { computeViewport, fitCanvas, logicalToMap, screenToLogical } from './render/viewport';
import { debugKey, debugLabel, isDebugMode, makeDebugClock, simDt } from './ui/debug';
import { clearSpeech, pushSpeech, tickSpeech } from './ui/speech';
import { currentBanner, noteFallen, tickFallen, timeScale } from './ui/fallen';
import { applyStageClear, canSkipIntro, markIntroRead } from './save/progression';
import { hitRect, pickUnit } from './ui/hit';
import { resolveMapGesture } from './ui/input';
import {
  BOTTOM_PANEL_Y, BTN, MESSAGE_BAR, SORTIE_BTN, START_BTN, STAGE_LIST_VIEW, TALK_FONT, TALK_MAX_LINES,
  portraitSlot, resultSlot, rosterSlot, stageListContentH,
} from './ui/layout';
import { clampScroll, isTap, maxScroll } from './ui/scroll';
import { drawEnemyList, drawSortieList, drawStatCard } from './ui/card-view';
import { applySortieToggle, closeOverlay, overlayTap } from './ui/overlay';
import type { Overlay, SortieOverlay } from './ui/overlay';
import { stageTapTarget } from './ui/select-tap';
import { allyCardFromSave, cardFromDef, cardFromGain, cardFromUnit, enemyCard, stageEnemies } from './ui/stat-card';
import type { StatCard } from './ui/stat-card';
import type { StageDef } from './engine/schema';
import { nextInterrupt } from './ui/interrupts';
import type { Interrupt } from './ui/interrupts';
import { levelUpCard, mergeLevelUps } from './ui/levelup';
import { partyIds } from './core/party';
import {
  drawBottomBar, drawDefeat, drawLoadErrors, drawPlacement, drawResult,
  drawFallenBanner, drawSpeechBar, drawStageSelect, drawTalk, drawTitle,
} from './ui/screens';
import { advanceTalk, skipTalk, tickTalk } from './ui/talk';
import { loadSave, newSave } from './save/save';
import type { BattleState, Unit, Vec2 } from './core/types';
import { createApp, persist } from './screens/shared/app';
import type { App } from './screens/shared/app';
import { TALK_MAX_WIDTH, beginStage, startTalk } from './screens/shared/session';
import type { BattleSession } from './screens/shared/session';

const FIXED_DT = 1 / 60;

const canvas = document.getElementById('game') as HTMLCanvasElement;
const stageBox = document.getElementById('stage') as HTMLElement;
const ctx = canvas.getContext('2d')!;

function resize(): void {
  const box = stageBox.getBoundingClientRect();
  const fit = fitCanvas(box.width, box.height, window.devicePixelRatio);
  canvas.style.width = `${fit.cssW}px`;
  canvas.style.height = `${fit.cssH}px`;
  // 当てたあとの実寸から backing store を決める。CSS が何らかの制約を効かせても、
  // 描画と入力が同じ実寸を見ているかぎりクリック位置はずれない
  const actual = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.round(actual.width * window.devicePixelRatio));
  canvas.height = Math.max(1, Math.round(actual.height * window.devicePixelRatio));
  // width への代入でコンテキストの状態が全部リセットされるので、ここで毎回入れ直す
  ctx.imageSmoothingEnabled = false;
}
// window の resize ではブラウザズームによる devicePixelRatio の変化を拾えない
new ResizeObserver(resize).observe(stageBox);

/**
 * 要素のサイズが変わらずに devicePixelRatio だけが変わった場合は ResizeObserver が発火しない。
 * resolution のメディアクエリは今の dpr にしか一致しないので、変わるたびに新しい dpr で張り直す
 */
function watchDpr(): void {
  const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  mq.addEventListener('change', () => {
    resize();
    watchDpr();
  }, { once: true });
}
watchDpr();
resize();

const loadResult = loadRegistry(SKILL_EFFECT_IDS);
if (!loadResult.ok) {
  // 部分的に読めたぶんで続行しない。アセットを足したその場で事故に気づけることを優先する
  const vp = computeViewport(canvas.width, canvas.height);
  ctx.setTransform(vp.scale, 0, 0, vp.scale, vp.offsetX, vp.offsetY);
  drawLoadErrors(ctx, loadResult.errors);
  throw new Error(`assets の 読み込みに 失敗: ${loadResult.errors.length} 件`);
}
const registry = loadResult.value;

/** ?shot のとき（撮影）。種と時計を固定し、ループを回さずに window.__shot でコマを進める */
const shotMode = parseShotMode(window.location.search);
/** ?debug のときだけ、戦闘中の一時停止・コマ送り・スロー再生を効かせる（攻撃コマの確認用） */
const debugMode = isDebugMode(window.location.search);
const debugClock = makeDebugClock();
if (debugMode) {
  window.addEventListener('keydown', (ev) => {
    if (debugKey(debugClock, ev.key, ev.repeat)) ev.preventDefault();
  });
}

const app: App = createApp(registry, loadSave(window.localStorage, registry), {
  storage: window.localStorage,
  /** 会話の文字幅測定。ctx を閉じ込めるので会話の処理は Canvas を知らない */
  measure: (t) => {
    ctx.save();
    ctx.font = TALK_FONT;
    const w = ctx.measureText(t).width;
    ctx.restore();
    return w;
  },
  capture: (pointerId) => canvas.setPointerCapture(pointerId),
  seed: () => (shotMode !== null ? shotMode.seed : Date.now() % 100000),
  debug: debugMode,
  debugClock,
});

function stageScrollMax(): number {
  return maxScroll(stageListContentH(registry.stages.length), STAGE_LIST_VIEW.h);
}

/**
 * 重ねる物を開く。開いたとき、進行中のドラッグ（ステージ一覧のスクロール・マップの操作）は終える。
 * 終えないと、別の指で押した下で、最初の指のドラッグが動き続ける。重ねる物を開くところはすべてここを通す
 */
function openOverlay(o: Overlay): void {
  app.overlay = o;
  app.select.drag = null;
  if (app.session) {
    app.session.pointerStart = null;
    app.session.dragMap = null;
  }
}

/** 出撃の一覧の枠に出す名前。定義が無い id は id のまま */
function unitName(id: string): string {
  return lookupDef(registry, id)?.name ?? id;
}

/** 出撃の一覧の「強さ」で開くカード。出撃の候補の今の進行（レベル・能力の加算）から出す */
function sortieCard(stage: StageDef, id: string): StatCard {
  const def = registry.units.get(id)!;
  const p = sortieProgress(stage, app.save, id);
  return { ...cardFromDef(registry, id, statsForLevel(def, p.level, registry.growth.hpScale, p.bonus)), level: p.level };
}

/** 「決める」。選んだ内容が今の場と同じなら閉じるだけ。違えば、選んだ内容で戦いの状態を作り直す */
function decideSortie(o: SortieOverlay): void {
  const s = app.session;
  if (!s) return;
  const onField = s.battle.units.filter((u) => u.side === 'player');
  const same = onField.length === o.chosen.length && onField.every((u) => o.chosen.includes(u.defId));
  if (!same) {
    const kept = new Map<string, Vec2>(onField.map((u) => [u.defId, { ...u.pos }]));
    s.battle = rebuildForSortie(registry, o.stage, app.save, s.seed, o.chosen, kept);
    s.selected = null;
  }
  app.overlay = null;
}

/** 重ねている物の上を押したときの処理 */
function tapOverlay(p: Vec2): void {
  const overlay = app.overlay;
  if (!overlay) return;
  const t = overlayTap(overlay, p);
  if (t.type === 'close') app.overlay = closeOverlay(overlay);
  else if (t.type === 'open') openOverlay({ kind: 'card', card: t.card, back: overlay });
  else if (overlay.kind === 'sortie') {
    if (t.type === 'toggle') app.overlay = applySortieToggle(overlay, t.id, unitName);
    else if (t.type === 'strength') openOverlay({ kind: 'card', card: sortieCard(overlay.stage, t.id), back: overlay });
    else if (t.type === 'decide') decideSortie(overlay);
  }
}

function drawOverlay(): void {
  const overlay = app.overlay;
  if (!overlay) return;
  if (overlay.kind === 'card') drawStatCard(ctx, registry, overlay.card, images, '閉じる');
  else if (overlay.kind === 'sortie') {
    const stage = overlay.stage;
    drawSortieList(ctx, registry, overlay, (id) => sortieProgress(stage, app.save, id).level, images);
  } else drawEnemyList(ctx, registry, overlay, images);
}

/** 選択画面に入るたびに一番上へ戻す */
function toStageSelect(): void {
  app.select.scrollY = 0;
  app.overlay = null;
  app.select.drag = null;
  app.scene = 'select';
}

/** 攻撃モーションの長さ。シートを持たないユニットは null */
function attackDuration(defId: string): number | null {
  const def = lookupDef(registry, defId);
  const sheet = def?.sprites.map;
  if (!sheet) return null;
  return sheet.attack.frames / sheet.attack.fps;
}
/** タップの判定に使う絵の中心（マップ座標）。足元より下の何も無い所で掴めないようにする */
function unitBody(u: Unit): Vec2 {
  const def = lookupDef(registry, u.defId);
  return def ? bodyCenter(u.pos, def, UNIT_R) : u.pos;
}
const images = makeImageCache(imageUrls());
let lastTime = performance.now();

function toLogical(ev: PointerEvent): Vec2 {
  const rect = canvas.getBoundingClientRect();
  const vp = computeViewport(rect.width, rect.height);
  return screenToLogical(vp, ev.clientX - rect.left, ev.clientY - rect.top);
}

/** 会話フェーズを終える。読み切った記録を残してから配置へ移る */
function endTalk(s: BattleSession): void {
  const next = markIntroRead(app.save, s.stageId);
  if (next !== app.save) {
    app.save = next;
    persist(app);
  }
  app.scene = 'placement';
}

/** 村の会話を終える。残っているレベルアップのカードがあれば先に出し、なければ戦闘へ戻る */
function endVillageTalk(s: BattleSession): void {
  s.talk = null;
  // 同じ tick に加入の予約があれば、カードより先に加入の会話（次の update で nextInterrupt が拾う）
  app.scene = s.levelUps.length > 0 && s.battle.pendingRecruit === null ? 'levelup' : 'battle';
}

/** 加入の会話を終える。仲間を足して戦闘へ戻る */
function endRecruitTalk(s: BattleSession): void {
  completeRecruit(s.battle);
  s.talk = null;
  // 同じ tick のレベルアップのカードが残っていれば、戦闘が進む前に出す
  app.scene = s.levelUps.length > 0 ? 'levelup' : 'battle';
}

/** 勝利の後始末。会話があってもなくても、必ずここを1度だけ通す */
function finishStage(s: BattleSession): void {
  const r = applyStageClear(registry, app.save, s.stageId, s.battle);
  app.save = r.save;
  persist(app);
  app.result = { gains: r.gains, clear: r.clear };
  app.scene = 'result';
}

function onPointerDown(ev: PointerEvent): void {
  const p = toLogical(ev);
  const s = app.session;

  switch (app.scene) {
    case 'title':
      if (hitRect(BTN.titleNew, p)) {
        app.save = newSave(registry);
        persist(app);
        toStageSelect();
      } else if (app.hasSave && hitRect(BTN.titleContinue, p)) {
        toStageSelect();
      }
      return;

    case 'select': {
      if (app.overlay) {
        tapOverlay(p);
        return;
      }
      const ids = partyIds(registry, app.save.members);
      for (let i = 0; i < ids.length; i++) {
        if (hitRect(rosterSlot(i), p)) {
          openOverlay({ kind: 'card', card: allyCardFromSave(registry, app.save, ids[i]!), back: null });
          return;
        }
      }
      if (hitRect(STAGE_LIST_VIEW, p)) {
        app.select.drag = { pointerId: ev.pointerId, startY: p.y, startScrollY: app.select.scrollY };
        app.services.capture(ev.pointerId);
      }
      return;
    }

    case 'talk': {
      if (!s?.talk) return;
      const talk = s.talk;
      if (canSkipIntro(app.save, s.battle.stage) && hitRect(BTN.skip, p)) skipTalk(talk);
      else advanceTalk(talk, app.services.measure, TALK_MAX_WIDTH, TALK_MAX_LINES);
      if (talk.done) endTalk(s);
      return;
    }

    case 'levelup':
      if (!s) return;
      // どこを押しても札を 1 枚閉じる。全部閉じたら戦闘に戻る（加入の会話・勝利の会話は次の update で判定する）
      s.levelUps.shift();
      if (s.levelUps.length === 0) app.scene = 'battle';
      return;

    case 'event': {
      // 加入の会話。「飛ばす」は無く、タップは必ず 1 行進むだけ
      if (!s?.talk) return;
      advanceTalk(s.talk, app.services.measure, TALK_MAX_WIDTH, TALK_MAX_LINES);
      if (s.talk.done) {
        // 加入の会話なら仲間を足す。村の会話なら、残るカードがあれば先に出す
        if (s.eventTalkIsRecruit) endRecruitTalk(s);
        else endVillageTalk(s);
      }
      return;
    }

    case 'outro': {
      if (!s?.talk) return;
      // クリア済みのステージ（2周目以降）だけ「とばす」を出す
      if (app.save.clearedStageIds.includes(s.stageId) && hitRect(BTN.skip, p)) skipTalk(s.talk);
      else advanceTalk(s.talk, app.services.measure, TALK_MAX_WIDTH, TALK_MAX_LINES);
      if (s.talk.done) finishStage(s);
      return;
    }

    case 'placement': {
      if (!s) return;
      if (app.overlay) {
        tapOverlay(p);
        return;
      }
      const battle = s.battle;
      const candidates = sortieCandidates(registry, battle.stage, app.save.members);
      const canChoose = canChooseSortie(battle.stage, candidates);
      if (canChoose && hitRect(SORTIE_BTN, p)) {
        const chosen = battle.units.filter((u) => u.side === 'player').map((u) => u.defId);
        openOverlay({ kind: 'sortie', stage: battle.stage, candidates, chosen, message: null });
        return;
      }
      if (hitRect(canChoose ? START_BTN : MESSAGE_BAR, p)) {
        s.pointerStart = null;
        // 今の出撃を前回の出撃としてセーブに残し、挑み直しのために出撃と置き場所も覚える
        const players = battle.units.filter((u) => u.side === 'player');
        const sortie = players.map((u) => u.defId);
        app.save = { ...app.save, sortie };
        app.retryStart = { stageId: s.stageId, sortie, positions: new Map(players.map((u) => [u.defId, { ...u.pos }])) };
        persist(app); // ステージ開始時点を保存する
        beginBattle(battle);
        app.scene = 'battle';
        return;
      }
      beginMapPointer(s, p, ev);
      return;
    }

    case 'battle': {
      if (!s) return;
      if (s.pendingSkill) {
        s.pointerStart = null;
        s.commands.push({ type: 'skill', uid: s.pendingSkill, dest: logicalToMap(p) });
        s.pendingSkill = null;
        return;
      }
      beginMapPointer(s, p, ev);
      return;
    }

    case 'result': {
      if (app.overlay) {
        tapOverlay(p);
        return;
      }
      if (hitRect(BTN.next, p)) {
        toStageSelect();
        return;
      }
      // レベルアップした行を押すと、上がった能力の札が開く
      const gains = app.result?.gains.slice(0, MAX_PARTY) ?? [];
      for (let i = 0; i < gains.length; i++) {
        const g = gains[i]!;
        if (g.leveledUp && !g.joined && hitRect(resultSlot(i), p)) {
          openOverlay({ kind: 'card', card: cardFromGain(registry, g), back: null });
          return;
        }
      }
      return;
    }

    case 'defeat':
      if (!s) return;
      if (hitRect(BTN.retry, p)) beginStage(app, s.stageIndex, true);
      else if (hitRect(BTN.toSelect, p)) toStageSelect();
      return;
  }
}

function beginMapPointer(s: BattleSession, p: Vec2, ev: PointerEvent): void {
  const state = s.battle;
  if (s.pointerStart !== null) return; // 別の指のジェスチャが進行中は新しいジェスチャを始めない
  // drawBottomBar と同じ無フィルタ配列でインデックスを解決する。playerUnits() は retired を
  // 除外して再インデックスするため、これと混ぜるとポートレートの見た目とタップ対象がずれる
  const portraitUnits = state.units.filter((u) => u.side === 'player').slice(0, MAX_PARTY);
  for (let i = 0; i < MAX_PARTY; i++) {
    if (!hitRect(portraitSlot(i), p)) continue;
    s.pointerStart = null;
    const unit = portraitUnits[i];
    if (!unit || unit.retired) return;
    if (app.scene === 'placement') {
      // 配置の場面の顔の枠は、強さを見る札を開く（選ぶ・動かすのはマップ上の仲間を押す）
      openOverlay({ kind: 'card', card: cardFromUnit(registry, unit, null), back: null });
      return;
    }
    // ポートレートのタップは「選択して必殺技を出す」。選択の解除はマップ上の再タップで行う
    s.selected = unit.uid;
    if (app.scene !== 'battle') return;
    if (unit.skillId === null || state.time < unit.skillCooldownUntil) return;
    if (skillParam(state.reg, unit.skillId, 'needsDest', 0) === 1) s.pendingSkill = unit.uid;
    else s.commands.push({ type: 'skill', uid: unit.uid });
    return;
  }
  // 下パネルのタップはマップ操作に落とさない。マップの外を移動先に解釈させない
  if (p.y >= BOTTOM_PANEL_Y) {
    s.pointerStart = null;
    return;
  }
  const startMap = logicalToMap(p);
  const uid = pickUnit(playerUnits(state), startMap, undefined, unitBody);
  if (uid === null && app.scene === 'placement') {
    // 仲間に当たらず敵に当たったら、その敵の札を開く（敵は置ける範囲の外にいるので、移動の操作とぶつからない）
    const enemyUid = pickUnit(state.units.filter((e) => e.side === 'enemy'), startMap, undefined, unitBody);
    const enemy = state.units.find((u) => u.uid === enemyUid);
    if (enemy) {
      const name = lookupDef(registry, enemy.defId)?.name;
      const count = stageEnemies(registry, state.stage).find((e) => e.name === name)?.count ?? 1;
      openOverlay({ kind: 'card', card: cardFromUnit(registry, enemy, count), back: null });
      return;
    }
  }
  s.pointerStart = {
    uid,
    startMap,
    wasSelected: uid !== null && s.selected === uid,
    pointerId: ev.pointerId,
  };
  s.dragMap = startMap;
  app.services.capture(ev.pointerId);
  if (uid !== null) {
    s.selected = uid; // 掴んだ時点で見た目に反映する。解除は pointerup で判定する
  }
}

function onPointerMove(ev: PointerEvent): void {
  const drag = app.select.drag;
  if (drag && ev.pointerId === drag.pointerId) {
    const dy = toLogical(ev).y - drag.startY;
    app.select.scrollY = clampScroll(drag.startScrollY - dy, stageScrollMax());
    return;
  }
  const s = app.session;
  if (!s?.pointerStart || ev.pointerId !== s.pointerStart.pointerId) return;
  s.dragMap = logicalToMap(toLogical(ev));
}

function onPointerUp(ev: PointerEvent): void {
  const drag = app.select.drag;
  if (drag && ev.pointerId === drag.pointerId) {
    app.select.drag = null;
    const p = toLogical(ev);
    // 指がほとんど動いていなければ選んだとみなす。動いていればスクロールだった
    if (app.scene === 'select' && !app.overlay && isTap(p.y - drag.startY)) {
      const target = stageTapTarget(registry, app.save, { x: p.x, y: p.y + app.select.scrollY });
      if (target.type === 'stage') {
        beginStage(app, target.index, false);
      } else if (target.type === 'enemies') {
        const stage = registry.stages[target.index]!;
        const enemies = stageEnemies(registry, stage);
        openOverlay({
          kind: 'enemies', title: stage.name, enemies,
          cards: enemies.map((e) => enemyCard(registry, e.defId, e.count, stage.enemyLevel)),
        });
      }
    }
    return;
  }
  const s = app.session;
  if (!s?.pointerStart || ev.pointerId !== s.pointerStart.pointerId) return;
  const start = s.pointerStart;
  s.pointerStart = null;
  s.dragMap = null;
  if (app.scene !== 'placement' && app.scene !== 'battle') return;

  const endMap = logicalToMap(toLogical(ev));
  const g = resolveMapGesture(start, endMap, s.selected);
  switch (g.type) {
    case 'select':
      s.selected = g.uid;
      return;
    case 'deselect':
      s.selected = null;
      return;
    case 'moveUnit':
      if (app.scene === 'battle') {
        s.commands.push({ type: 'move', uid: g.uid, dest: g.dest });
        cancelDash(s.effects, g.uid);
      }
      else placeUnit(s.battle, g.uid, g.dest);
      return;
    case 'none':
      return;
  }
}

function onPointerCancel(ev: PointerEvent): void {
  const drag = app.select.drag;
  if (drag && ev.pointerId === drag.pointerId) {
    app.select.drag = null;
    return;
  }
  const s = app.session;
  if (!s?.pointerStart || ev.pointerId !== s.pointerStart.pointerId) return;
  s.pointerStart = null;
  s.dragMap = null;
}

canvas.addEventListener('pointerdown', onPointerDown);
canvas.addEventListener('pointermove', onPointerMove);
canvas.addEventListener('pointerup', onPointerUp);
canvas.addEventListener('pointercancel', onPointerCancel);

function update(realDt: number): void {
  const phase = app.scene;
  const s = app.session;
  // 一時停止とスロー再生は戦闘中だけ。会話や画面遷移まで止めると操作できなくなる
  const base = debugMode && phase === 'battle' ? simDt(debugClock, realDt, FIXED_DT) : realDt;
  // 仲間が倒れた間は画面の時間をゆっくりにする（帯の長さは実時間で数える）
  // 一時停止中のコマ送り（1 入力 = 1 歩）にはゆっくりを掛けない
  const stepping = debugMode && debugClock.paused;
  if (!s) return;
  const dt = phase === 'battle' && !stepping ? base * timeScale(s.fallen) : base;
  tickEffects(s.effects, dt);
  if ((phase === 'talk' || phase === 'outro' || phase === 'event') && s.talk) {
    tickTalk(s.talk, dt);
    return;
  }
  if (phase !== 'battle') return;
  const battle = s.battle;
  syncDisplayedHp(s.effects, battle.units, dt);
  tickSpeech(s.speech, dt);
  tickFallen(s.fallen, realDt);

  s.accumulator += dt;
  let interrupt: Interrupt | null = null;
  while (s.accumulator >= FIXED_DT) {
    s.accumulator -= FIXED_DT;
    const batch = s.commands.splice(0, s.commands.length);
    step(battle, batch, FIXED_DT);
    spawnEffects(s.effects, battle.events);
    noteFallen(s.fallen, battle.reg, battle.events);
    noteAttacks(s.anim, battle.events, battle.time, attackDuration);
    pushSpeech(s.speech, pickDialogue(battle.reg, battle.events));
    s.levelUps = mergeLevelUps(s.levelUps, battle.events);
    // 村の会話・加入の会話・レベルアップのカードの間は戦闘を止める（先に出す順は nextInterrupt）
    // 負けが決まった tick は止めず、そのまま負けの画面へ進む
    interrupt = battle.phase === 'defeat' ? null : nextInterrupt(battle.events, s.levelUps, battle.pendingRecruit);
    if (interrupt !== null) break;
  }
  if (interrupt !== null) {
    // 会話・カードのあとに、前のタップで構えた必殺技が勝手に出ないようにする。battle の状態は止まったまま残る
    s.accumulator = 0;
    s.pendingSkill = null;
    s.pointerStart = null;
    s.dragMap = null;
    clearSpeech(s.speech);
    resetAnim(s.anim);
    if (interrupt.kind === 'levelUp') {
      app.scene = 'levelup';
      return;
    }
    if (interrupt.kind === 'village') {
      s.talk = startTalk(app, pickVillageTalk(registry, battle.stage, interrupt.villageId, interrupt.visitorDefId));
      s.eventTalkIsRecruit = false;
      if (s.talk.done) endVillageTalk(s);
      else app.scene = 'event';
      return;
    }
    // 村の加入は村人との会話から、説得は加入の会話だけ
    const pending = battle.pendingRecruit!;
    const lines = pending.village !== null
      ? pickVillageTalk(registry, battle.stage, pending.village.villageId, pending.village.visitorDefId)
      : pickRecruitTalk(registry, pending.recruit);
    s.talk = startTalk(app, lines);
    s.eventTalkIsRecruit = true;
    if (s.talk.done) endRecruitTalk(s);
    else app.scene = 'event';
    return;
  }
  updateMotion(s.anim, battle.units, battle.time);

  if (battle.phase === 'defeat') {
    app.scene = 'defeat';
  } else if (battle.phase === 'victory') {
    clearSpeech(s.speech);   // 会話の邪魔になるので消す。時間は止まっている
    s.talk = startTalk(app, pickStageOutro(registry, battle.stage));
    if (s.talk.done) finishStage(s);
    else {
      // battle.time は勝利で止まる。anim を持ち越すと最後の攻撃者が
      // 攻撃コマのまま固まって見えるので、アウトロ開始時にクリアする
      resetAnim(s.anim);
      app.scene = 'outro';
    }
  }
}

function render(): void {
  const vp = computeViewport(canvas.width, canvas.height);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(vp.scale, 0, 0, vp.scale, vp.offsetX, vp.offsetY);

  const s = app.session;
  switch (app.scene) {
    case 'title':
      drawTitle(ctx, app.hasSave);
      break;
    case 'select':
      drawStageSelect(ctx, registry, app.save, images, app.select.scrollY);
      drawOverlay();
      break;
    case 'talk':
      if (s?.talk) {
        drawBattle(ctx, registry, s.battle, null, s.effects, s.escorts, images, s.anim);
        drawTalk(ctx, registry, s.talk, canSkipIntro(app.save, s.battle.stage), images);
      }
      break;
    case 'outro':
      if (s?.talk) {
        drawBattle(ctx, registry, s.battle, null, s.effects, s.escorts, images, s.anim);
        drawTalk(ctx, registry, s.talk, app.save.clearedStageIds.includes(s.stageId), images);
      }
      break;
    case 'event':
      if (s?.talk) {
        drawBattle(ctx, registry, s.battle, null, s.effects, s.escorts, images, s.anim);
        drawTalk(ctx, registry, s.talk, false, images);
      }
      break;
    case 'placement':
      if (s) {
        const battle = s.battle;
        drawBattle(ctx, registry, battle, s.selected, s.effects, s.escorts, images, s.anim);
        drawBottomBar(ctx, registry, battle, s.selected, s.escorts, images);
        drawPlacement(ctx, battle, canChooseSortie(battle.stage, sortieCandidates(registry, battle.stage, app.save.members)));
        drawOverlay();
      }
      break;
    case 'levelup':
      if (s?.levelUps[0]) {
        drawBattle(ctx, registry, s.battle, null, s.effects, s.escorts, images, s.anim);
        drawBottomBar(ctx, registry, s.battle, null, s.escorts, images);
        drawStatCard(ctx, registry, levelUpCard(registry, s.levelUps[0]), images, '戦闘に 戻る');
      }
      break;
    case 'battle':
      if (s) {
        const battle = s.battle;
        drawBattle(ctx, registry, battle, s.selected, s.effects, s.escorts, images, s.anim);
        drawBottomBar(ctx, registry, battle, s.selected, s.escorts, images);
        if (debugMode) drawDebugOverlay(ctx, registry, battle, s.anim, debugLabel(debugClock));
        if (s.speech.current !== null) drawSpeechBar(ctx, registry, s.speech.current, images);
        const banner = currentBanner(s.fallen);
        if (banner !== null) drawFallenBanner(ctx, registry, banner, images);
      }
      break;
    case 'result':
      if (app.result && s) {
        drawResult(ctx, registry, app.result.gains, app.result.clear, registry.stages.find((st) => st.id === s.stageId)!, images);
      }
      drawOverlay();
      break;
    case 'defeat':
      drawDefeat(ctx);
      break;
  }

  const dragUid = s?.pointerStart?.uid ?? null;
  const dragPhaseOk = app.scene === 'placement' || app.scene === 'battle';
  if (s && dragPhaseOk && dragUid !== null && s.dragMap !== null) {
    const battle: BattleState = s.battle;
    const unit = battle.units.find((u) => u.uid === dragUid)!;
    if (app.scene === 'placement') {
      const blocked = !canPlaceAt(battle.stage, battle.grid, s.dragMap);
      drawDragPreview(ctx, registry, unit.pos, s.dragMap, unit.defId, blocked, images);
    } else {
      // 戦闘中は、歩けない場所でも最寄りの歩けるマスへ置き換えて進む。離したときの行き先を見せる
      const dest = resolveMoveDest(battle.grid, unit.pos, s.dragMap);
      drawDragPreview(ctx, registry, unit.pos, dest ?? s.dragMap, unit.defId, dest === null, images);
    }
  }
}

function loop(now: number): void {
  const dt = Math.min(0.25, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  render();
  requestAnimationFrame(loop);
}

if (shotMode !== null) {
  let shotTime = 0;
  setClock(() => shotTime * 1000);
  (window as unknown as { __shot: unknown }).__shot = {
    ready: () => allLoaded(images),
    step(frames: number): void {
      for (let i = 0; i < frames; i++) {
        shotTime += FIXED_DT;
        update(FIXED_DT);
        render();
      }
    },
  };
  render();
} else {
  requestAnimationFrame(loop);
}
