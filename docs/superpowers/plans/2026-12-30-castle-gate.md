# 門を城の入り口にする Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ステージ 9・17 の門を、左右の端まで続く高い城壁と 2 本の塔を持つ、城の入り口にする。

**Architecture:** ステージの JSON（地図・凡例・敵の位置）だけを変える。壁・塔・門の絵と描画は今あるものが地図から組み立てるので、描画のコードは変えない。

**Tech Stack:** TypeScript、Vitest、Canvas2D

**Spec:** `docs/superpowers/specs/2026-12-30-castle-gate-design.md`

## Global Constraints

- 作業ブランチは `feat/castle-gate`（`origin/develop` から分けてある）
- 新しい絵を足さない。`src/` の描画のコードを変えない。勝ちの条件と会話を変えない
- コミットは Conventional Commits + 日本語の要約
- `npm run balance` はこの計画では流さない（develop から main へ出す前にステージ 9 で流して調整する）
- push と PR は、依頼者に頼まれたときだけ。push する前に `HANDOVER.md` の `## 進捗` を直す

## Review Focus

- 敵・見張りの持ち場・増援の出る場所が壁の中に残る → 敵が動けない。読み込みの検査（`src/engine/schema/stage.ts` の `checkWalkable`）がすでに止めるので、テストは足さない
- 塔の頭・門の絵が、壁の手前に下げた敵や HP バーに重なって見づらい → Task 2 で画面を見る

---

### Task 1: 2 つのステージの地図と敵の位置

**Files:**
- Create: `src/engine/stage-gate.test.ts`
- Modify: `assets/stages/stage9.json`（`mapRows`・`legend`・`enemies`・`waves`）
- Modify: `assets/stages/stage17.json`（`mapRows`・`legend`）

**Interfaces:**
- Consumes: `testRegistry()`（`src/core/testing`）
- Produces: なし

- [ ] **Step 1: 失敗するテストを書く**

```ts
import { describe, expect, it } from 'vitest';
import { testRegistry } from '../core/testing';

const CASTLE_ROWS = [
  '################',
  '#WWTWWQQQQWWTWW#',
  '#wwtwwQQQQwwtww#',
  '#wwwwwlmmrwwwww#',
];

const stageOf = (id: string) => testRegistry().stages.find((s) => s.id === id)!;

describe('門が城の入り口になっているステージ', () => {
  for (const id of ['stage9', 'stage17']) {
    it(`${id}: 上の 4 行は、左右の端まで続く城壁と 2 本の塔`, () => {
      const stage = stageOf(id);
      expect(stage.mapRows.slice(0, 4)).toEqual(CASTLE_ROWS);
      expect(stage.legend!.T).toMatchObject({ terrain: 'tower-top', walkable: false });
      expect(stage.legend!.t).toMatchObject({ terrain: 'tower-front', walkable: false });
    });

  }
});
```

- [ ] **Step 2: 失敗を確かめる**

Run: `npx vitest run src/engine/stage-gate.test.ts`
Expected: 2 件とも FAIL

- [ ] **Step 3: 地図を直す**

`stage9.json` と `stage17.json` の `mapRows` の 0〜3 行目を `CASTLE_ROWS` と同じ 4 行にする。4 行目から下は変えない。`legend` に足す:

```json
"T": { "terrain": "tower-top", "walkable": false },
"t": { "terrain": "tower-front", "walkable": false }
```

各ファイルの今の書き方（空白の入れ方）に合わせる。

- [ ] **Step 4: 敵が壁の中に残ることを、読み込みの検査で確かめる**

Run: `npx vitest run src/engine/stage-gate.test.ts`
Expected: 2 件とも FAIL。理由は「assets の よみこみに しっぱい」で、`stage9.json` の敵・持ち場・増援に「足元が 通れない マスに かかる」が出る（`stage17.json` は出ない）

- [ ] **Step 5: ステージ 9 の敵を下げる**

`y` だけを直し、`x` と数は変えない。

| 対象（`stage9.json`） | 今 | 直した後 |
|---|---|---|
| `enemies` の 6 体（x = 44・80・116・396・432・468）の `pos.y` と `ai.post.y` | 96 | 144 |
| `waves` の `{ "x": 48, "y": 80 }`（7 体） | 80 | 144 |
| `waves` の `{ "x": 432, "y": 80 }`（4 体） | 80 | 144 |

- [ ] **Step 6: 全部のテストとビルドを通す**

Run: `npm test && npm run build`
Expected: すべて PASS（直す前は 103 ファイル・2151 件。ここで 1 ファイル・2 件増える）、ビルド成功

- [ ] **Step 7: コミット**

```bash
git add src/engine/stage-gate.test.ts assets/stages/stage9.json assets/stages/stage17.json
git commit -m "feat: ステージ 9・17 の門を、城壁と塔のある城の入り口にする"
```

---

### Task 2: ゲームの画面で確かめる

**Files:**
- 変えない（撮影の道具と画像はスクラッチパッドに置く）

**Interfaces:**
- Consumes: Task 1 の地図
- Produces: 依頼者に見せる Artifact

- [ ] **Step 1: 2 つのステージの戦闘画面を撮る**

`npm run dev` の URL に `?trial=stage9`・`?trial=stage17` を付けて開き、戦闘の画面まで進めて撮る（`docs/development.md` の CDP の手順。道具は `tools/cdp.ts`、Chromium は `~/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome`）。ステージ 9 は、始めの配置と、上の 2 か所から増援が出た後（29.6 秒より後）の 2 枚。

- [ ] **Step 2: 画面を見て確かめる**

- 壁が左右の端まで続き、門の裏へ回る道が無い
- 敵と HP バーが、壁・塔・門の絵に隠れていない
- ステージ 9 の門の両脇の敵と増援が、壁の手前に立っている

違っていたら直し、直せない点は見た目を添えて依頼者に伝える。

- [ ] **Step 3: 依頼者に見せる**

撮った画像を data URI で埋め込んだ HTML を Artifact にして、URL を伝える。

- [ ] **Step 4: 進捗台帳を写す（subagent-driven で台帳ができたときだけ）**

`.superpowers/sdd/<計画>/progress.md` を `docs/superpowers/ledgers/2026-12-30-castle-gate.md` に写してコミットする。
