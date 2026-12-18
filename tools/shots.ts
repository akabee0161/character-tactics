// 全画面を固定の種・固定の時計で撮る CLI。使い方: npm run shots [-- --out <dir>]（既定 out/shots）
// 環境変数 CHROME（Chromium の実行ファイル）が要る。CDP のポートは CDP_PORT（既定 9333）。
// 終了コード: 0 = 撮れた、2 = 撮れなかった（CHROME が無い・ページが開けない・時間切れなど）
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { evaluate, launchChrome, openPage, screenshot, startDevServer, waitFor } from './cdp';
import { SAVES, SCENARIO } from './shots-scenario';
import { SAVE_KEY } from '../src/save/save';
import { LOGICAL_H, LOGICAL_W } from '../src/render/viewport';
import type { Cdp } from './cdp';
import type { Vec2 } from '../src/core/types';

const WAIT_MS = 60000;
const TOTAL_LIMIT_MS = 600000;
const DRAG_STEPS = 8;

function parseOut(argv: string[]): string {
  let out = 'out/shots';
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--') continue;
    if (a === '--out') {
      const v = argv[i + 1];
      if (v === undefined || v.startsWith('--')) {
        console.error('--out には保存先のディレクトリを書いてください');
        process.exit(2);
      }
      out = v;
      i++;
    } else {
      console.error(`引数が不正です: ${a}\n使い方: npm run shots [-- --out <dir>]`);
      process.exit(2);
    }
  }
  return out;
}

async function mouse(cdp: Cdp, type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', p: Vec2): Promise<void> {
  await cdp.send('Input.dispatchMouseEvent', {
    type, x: p.x, y: p.y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1,
  });
}

async function main(): Promise<number> {
  const outDir = parseOut(process.argv.slice(2));
  const chrome = process.env.CHROME;
  if (chrome === undefined || chrome === '') {
    console.error('環境変数 CHROME に Chromium の実行ファイルを入れてください');
    return 2;
  }
  const port = Number(process.env.CDP_PORT ?? 9333);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error(`CDP_PORT が不正です: ${process.env.CDP_PORT}`);
    return 2;
  }
  const names = SCENARIO.flatMap((s) => ('shot' in s ? [s.shot] : []));
  if (new Set(names).size !== names.length) {
    console.error('台本に同じ名前の撮影がある');
    return 2;
  }

  let dev: Awaited<ReturnType<typeof startDevServer>> | null = null;
  let browser: Awaited<ReturnType<typeof launchChrome>> | null = null;
  let stopLaunching: (() => Promise<void>) | null = null; // 起動待ちの間の Chromium
  stopAll = async () => {
    await browser?.close().catch(() => undefined);
    await stopLaunching?.().catch(() => undefined);
    await dev?.close().catch(() => undefined);
  };
  try {
    dev = await startDevServer();
    browser = await launchChrome({ chrome, port, onSpawn: (stop) => { stopLaunching = stop; } });
    const { cdp } = browser;
    let url = `${dev.url}?shot`;
    const size = { width: LOGICAL_W, height: LOGICAL_H };
    await openPage(cdp, url, size);
    await waitFor<boolean>(cdp, 'window.__shot?.ready() ? true : null', WAIT_MS);
    mkdirSync(outDir, { recursive: true });
    for (const s of SCENARIO) {
      if ('save' in s) {
        const save = SAVES[s.save];
        if (save === undefined) throw new Error(`台本にあるセーブが SAVES に無い: ${s.save}`);
        const js = save === null
          ? `localStorage.removeItem(${JSON.stringify(SAVE_KEY)})`
          : `localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(save))})`;
        await evaluate(cdp, `(${js}, true)`);
        // 同じ URL を続けて開き直すと、3 回目からページが立ち上がらないことがある。いったん空のページを挟む
        await openPage(cdp, 'about:blank', size);
        url = `${dev.url}?shot${s.allies === undefined ? '' : `&allies=${s.allies}`}`;
        await openPage(cdp, url, size);
        await waitFor<boolean>(cdp, 'window.__shot?.ready() ? true : null', WAIT_MS);
      } else if ('tap' in s) {
        await mouse(cdp, 'mousePressed', s.tap);
        await mouse(cdp, 'mouseReleased', s.tap);
      } else if ('drag' in s) {
        const { from, to } = s.drag;
        await mouse(cdp, 'mousePressed', from);
        for (let i = 1; i <= DRAG_STEPS; i++) {
          await mouse(cdp, 'mouseMoved', { x: from.x + ((to.x - from.x) * i) / DRAG_STEPS, y: from.y + ((to.y - from.y) * i) / DRAG_STEPS });
        }
        await mouse(cdp, 'mouseReleased', to);
      } else if ('step' in s) {
        await evaluate(cdp, `window.__shot.step(${s.step})`);
      } else {
        await screenshot(cdp, join(outDir, `${s.shot}.png`));
        console.log(`撮った: ${s.shot}`);
      }
    }
    return 0;
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    return 2;
  } finally {
    await stopAll();
  }
}

let stopAll: () => Promise<void> = async () => undefined;

const hardLimit = setTimeout(() => {
  console.error(`時間切れ: 全体で ${TOTAL_LIMIT_MS / 1000} 秒を超えた`);
  void stopAll().finally(() => process.exit(2));
}, TOTAL_LIMIT_MS);
for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    console.error(`${sig} を受けた。後始末をして終わる`);
    void stopAll().finally(() => process.exit(2));
  });
}

main().then(
  (code) => { clearTimeout(hardLimit); process.exit(code); },
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(2);
  },
);
