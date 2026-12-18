// テスト専用。画面の処理（scene.ts）を Canvas もブラウザも無しで動かすための App を作る。本番のコードからは import しない
import { SKILL_EFFECT_IDS } from '../../core/skills';
import { loadRegistry } from '../../engine/loader';
import type { Registry } from '../../engine/registry';
import { SAVE_KEY } from '../../save/save';
import type { SaveData, StorageLike } from '../../save/save';
import { makeDebugClock } from '../../ui/debug';
import { createApp } from './app';
import type { App } from './app';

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

/** 本物の registry・メモリの storage・1 文字 10px で測る measure・種 1 の App */
export function makeTestApp(opts: { save?: SaveData; failWrites?: boolean } = {}): App & {
  services: App['services'] & { storage: ReturnType<typeof memoryStorage> };
} {
  const storage = memoryStorage(opts.failWrites ?? false);
  const app = createApp(testRegistry(), opts.save ?? null, {
    storage,
    measure: (t) => t.length * 10,
    capture: () => {},
    seed: () => 1,
    debug: false,
    debugClock: makeDebugClock(),
  });
  return app as App & { services: App['services'] & { storage: ReturnType<typeof memoryStorage> } };
}
