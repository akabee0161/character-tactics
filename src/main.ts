import { makeTalkSound } from './audio/web-audio';
import { SKILL_EFFECT_IDS } from './core/skills';
import type { Vec2 } from './core/types';
import { parseShotMode, shotStorage, withShotAllies } from './dev/shot-mode';
import { trialSave } from './dev/trial';
import { imageUrls, loadRegistry } from './engine/loader';
import { setClock } from './render/clock';
import { allLoaded, makeImageCache } from './render/images';
import { computeViewport, fitCanvas, screenToLogical } from './render/viewport';
import { loadSave, writeSave } from './save/save';
import { createApp } from './screens/shared/app';
import { FIXED_DT } from './screens/shared/scene';
import type { PointerIn } from './screens/shared/scene';
import { SCENES } from './screens/shared/scenes';
import { debugKey, isDebugMode, makeDebugClock } from './screens/shared/debug';
import { TALK_FONT } from './screens/shared/layout';
import { drawLoadErrors } from './screens/shared/load-errors';

/**
 * 起動・キャンバスの大きさ合わせ・ループだけを持つ。画面ごとの入力・更新・描画は
 * src/screens/<画面>/ の部品（SCENES）が持ち、ここは今の画面へ渡すだけ
 */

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
/** ?shot のとき（撮影）。種と時計を固定し、ループを回さずに window.__shot でコマを進める */
const shotMode = parseShotMode(window.location.search);
// 撮影のときだけ、&allies=N で仲間を N 人に増やす（16 人以上の画面を撮る）
const registry = shotMode?.allies != null ? withShotAllies(loadResult.value, shotMode.allies) : loadResult.value;
/** ?debug のときだけ、戦闘中の一時停止・コマ送り・スロー再生を効かせる（攻撃コマの確認用） */
const debugMode = isDebugMode(window.location.search);
const debugClock = makeDebugClock();
if (debugMode) {
  window.addEventListener('keydown', (ev) => {
    if (debugKey(debugClock, ev.key, ev.repeat)) ev.preventDefault();
  });
}

/** ?trial=<ステージ> のとき（試遊）。そのステージの手前まで進めたセーブで始める */
const trial = trialSave(registry, window.location.search);
// &allies=N と ?trial のときは、通常のセーブを書き換えないよう、書き込みを元の保存先へ届かせない
const storage = shotMode?.allies != null || trial !== null ? shotStorage(window.localStorage) : window.localStorage;
// 読み直しても本物のセーブが出ないよう、手元の保存先に試遊のセーブを入れてから読む
if (trial !== null) writeSave(storage, trial);
// 撮影では鳴らさない
const sound = shotMode !== null ? { blip: () => {}, unlock: () => {} } : makeTalkSound();
const app = createApp(registry, loadSave(storage, registry), {
  storage,
  // 音の設定は試遊でも残す。撮影は手元の設定を書き換えない
  settings: shotMode !== null ? shotStorage(window.localStorage) : window.localStorage,
  // 会話の文字幅測定。ctx を閉じ込めるので会話の処理は Canvas を知らない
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
  sound,
});
const images = makeImageCache(imageUrls());

function toPointer(ev: PointerEvent): PointerIn {
  const rect = canvas.getBoundingClientRect();
  const vp = computeViewport(rect.width, rect.height);
  const p: Vec2 = screenToLogical(vp, ev.clientX - rect.left, ev.clientY - rect.top);
  return { p, pointerId: ev.pointerId };
}

canvas.addEventListener('pointerdown', (ev) => {
  sound.unlock();
  SCENES[app.scene].pointerDown?.(app, toPointer(ev));
});
canvas.addEventListener('pointermove', (ev) => SCENES[app.scene].pointerMove?.(app, toPointer(ev)));
canvas.addEventListener('pointerup', (ev) => {
  sound.unlock();
  SCENES[app.scene].pointerUp?.(app, toPointer(ev));
});
canvas.addEventListener('pointercancel', (ev) => SCENES[app.scene].pointerCancel?.(app, toPointer(ev)));

function update(realDt: number): void {
  SCENES[app.scene].update?.(app, realDt);
}

function render(): void {
  const vp = computeViewport(canvas.width, canvas.height);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(vp.scale, 0, 0, vp.scale, vp.offsetX, vp.offsetY);
  SCENES[app.scene].draw(app, ctx, images);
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
  let lastTime = performance.now();
  const loop = (now: number): void => {
    const dt = Math.min(0.25, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
