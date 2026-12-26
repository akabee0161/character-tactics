// テスト専用。画面の処理（scene.ts）を Canvas もブラウザも無しで動かすための App を作る。本番のコードからは import しない
import { SKILL_EFFECT_IDS } from '../../core/skills';
import { loadRegistry } from '../../engine/loader';
import type { Registry } from '../../engine/registry';
import { SAVE_KEY, newSave } from '../../save/save';
import { withShotAllies } from '../../dev/shot-mode';
import type { SaveData, StorageLike } from '../../save/save';
import { makeDebugClock } from './debug';
import { LOGICAL_H, LOGICAL_W } from '../../render/viewport';
import type { Rect, Vec2 } from '../../core/types';
import { canChooseSortie, sortieCandidates } from '../../core/sortie';
import { MESSAGE_BAR } from './layout';
import { START_BTN } from '../placement/layout';
import { createApp, goTo } from './app';
import { beginStage } from './session';
import type { App } from './app';
import { SCENES } from './scenes';

let cached: Registry | null = null;

/** 本物の assets から作った registry。読み込みは重いので 1 度だけ */
export function testRegistry(): Registry {
  if (cached === null) {
    const r = loadRegistry(SKILL_EFFECT_IDS);
    if (!r.ok) throw new Error(`assets の 読み込みに 失敗: ${r.errors.length} 件`);
    cached = r.value;
  }
  return cached;
}

/** メモリに書く storage。failWrites のときは書き込みで例外を投げる（容量切れ・禁止された環境） */
export function memoryStorage(failWrites = false): StorageLike & { written(): string | null } {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      if (failWrites) throw new Error('書き込みできない');
      store.set(k, v);
    },
    written: () => store.get(SAVE_KEY) ?? null,
  };
}

/** 枠の中の点。既定は真ん中 */
export function inside(r: Rect, dx = r.w / 2, dy = r.h / 2): Vec2 {
  return { x: r.x + dx, y: r.y + dy };
}

/** 今の画面の部品へ、指の入力を 1 つ渡す。画面が途中で替わったら、次の入力は替わった先の画面へ届く（ブラウザと同じ） */
export function pointer(app: App, kind: 'down' | 'move' | 'up' | 'cancel', p: Vec2, pointerId = 1): void {
  const scene = SCENES[app.scene];
  const ev = { p, pointerId };
  if (kind === 'down') scene?.pointerDown?.(app, ev);
  else if (kind === 'move') scene?.pointerMove?.(app, ev);
  else if (kind === 'up') scene?.pointerUp?.(app, ev);
  else scene?.pointerCancel?.(app, ev);
}

/** 同じ所で押して離す */
export function tap(app: App, p: Vec2, pointerId = 1): void {
  pointer(app, 'down', p, pointerId);
  pointer(app, 'up', p, pointerId);
}

/** 本物の registry・メモリの storage・1 文字 10px で測る measure・種 1 の App */
export function makeTestApp(opts: { save?: SaveData; failWrites?: boolean; allies?: number } = {}): App & {
  services: App['services'] & { storage: ReturnType<typeof memoryStorage> };
} {
  const storage = memoryStorage(opts.failWrites ?? false);
  // allies を渡すと、仲間が allies 人（全員が加わった状態）の App にする（16 人以上の画面を試す）
  const reg = opts.allies === undefined ? testRegistry() : withShotAllies(testRegistry(), opts.allies);
  const save = opts.save ?? (opts.allies === undefined ? null : { ...newSave(reg), members: [...reg.units.keys()] });
  const app = createApp(reg, save, {
    storage,
    settings: storage,
    measure: (t) => t.length * 10,
    capture: () => {},
    seed: () => 1,
    debug: false,
    debugClock: makeDebugClock(),
    sound: { blip: () => {}, unlock: () => {} },
  });
  return app as App & { services: App['services'] & { storage: ReturnType<typeof memoryStorage> } };
}

/** ステージを始めて、開始の会話を飛ばして配置の画面にした App */
export function placementApp(
  index = 0,
  opts: { save?: SaveData; failWrites?: boolean; allies?: number } = {},
): App & { services: App['services'] & { storage: ReturnType<typeof memoryStorage> } } {
  const app = makeTestApp(opts);
  beginStage(app, index, false);
  goTo(app, 'placement');
  return app;
}

/** 出撃を選べるステージは「始める」、選べないステージは上段の帯全体が「始める」 */
export function startButton(app: App): Rect {
  const stage = app.session!.battle.stage;
  return canChooseSortie(stage, sortieCandidates(app.reg, stage, app.save.members)) ? START_BTN : MESSAGE_BAR;
}

/** a が b の中に収まる */
export function rectInside(a: Rect, b: Rect): boolean {
  return a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
}

/** 画面（540×945）の中に収まる */
export function inScreen(r: Rect): boolean {
  return r.x >= 0 && r.y >= 0 && r.x + r.w <= LOGICAL_W && r.y + r.h <= LOGICAL_H;
}

/** 2 つの枠が重なる */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
