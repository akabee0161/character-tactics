# コードの整理（リファクタリング）実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 画面ごとの部品に分け、層の向きを正し、長いファイルを責務ごとに分けて、今後のステージ・仲間の追加と画面の微調整を、Claude が速く間違いなく行えるようにする。

**Architecture:** `main.ts` は起動・キャンバス・ループだけにし、10 個の `Phase` を `src/screens/<画面>/scene.ts`（Canvas を使わない、テストできる処理）と `view.ts`（描画）に分ける。画面をまたぐ状態は `App`（ゲーム全体）と `BattleSession`（1 回の戦闘）にまとめる。進行の規則は `src/save/progression.ts`、難易度の測定は `src/balance/` へ移し、層の向きはテスト（`src/layers.test.ts`）で守る。動きが変わっていないことは、固定シードの測定結果と全画面のスクリーンショットを、整理の前と画素・バイトで比べて示す。

**Tech Stack:** TypeScript 5.6、Vite 5、Vitest 2、Canvas2D、ヘッドレス Chromium（`tools/cdp.ts`）。依存は足さない。

**Spec:** `docs/superpowers/specs/2026-12-18-code-refactor-design.md`

## 実行するモデル（勧め）

| PR | タスク | 勧めるモデル | 理由 |
|---|---|---|---|
| PR 1 | Task 1〜5 | Sonnet | 道具の追加とファイルの移動が中心で、計画に名前と手順が決まっている |
| PR 2 | Task 6〜13 | Opus | 状態の分け方・画面の境目・テストの作り方など、計画が作り手に任せた判断が多い |
| PR 3 | Task 14〜15 | Sonnet | ファイルを分けて import を付け替える機械的な作業 |
| PR 4 | Task 16〜18 | Sonnet | 見本で依頼者の承認を得てから作る。README の書き直しは中身を落とさないことだけが要る |

モデルは PR の切れ目（マージの合図の後）で切り替える。

## Global Constraints

- 論理解像度 540 × 945、Canvas2D の描画（`src/render/viewport.ts`）は変えない
- `src/core/**` と `src/engine/**` は `window`・`document`・`localStorage` を参照しない。新しい `src/screens/*/scene.ts`・`src/balance/**` も参照しない（DOM は `main.ts` と `view.ts` と `src/dev/` だけ）
- Canvas の描画（`view.ts`・`src/render/battle/**`）にはユニットテストを書かない。テストは純ロジックとレイアウトの計算に寄せる
- 機能ブランチ → `develop` の PR。PR は 4 本。1 本ずつ作り、依頼者の合図でマージしてから次の PR の作業を始める
- コミットは Conventional Commits + 日本語の要約。PR の説明は `.github/pull_request_template.md` の 5 項目
- 整理の間、develop にほかの変更は入らない（依頼者）
- 各 PR の前に通すこと: `npm test`・`npm run test:full`・`npm run build`・`npm run unit-view`・下の「比べる手順」
- 整理の途中で不具合・不自然な動きを見つけたら、見た目や動きが変わっても直す。直した所は、比べる手順で出た差・理由と合わせて PR に書き、依頼者に報告する（「見た目を変えないため」に、あるべき修正を見送らない）
- 古いファイルを re-export だけの殻として残さない。import はすべて新しい場所へ付け替える
- 1 つの画面だけが使う物は、その画面のフォルダ（`src/screens/<画面>/`）へ置く。2 つ以上の画面が使う物は `src/screens/shared/` へ置く

## 比べる手順（各 PR で流す）

比べる元は Task 2 のコミット（撮影の仕組みだけを足し、整理はまだのもの）。結果は `out/refactor-baseline/`（git 管理外）に置く。無ければ、そのコミットを `git worktree add` で取り出して作り直す。

```bash
npm run shots -- --out out/refactor-now/shots
npm run shots:compare -- out/refactor-baseline/shots out/refactor-now/shots   # 終了コード 0 = 全画面で画素が一致
npm run balance -- --seeds 3 --through --json out/refactor-now/balance.json > /dev/null
cmp out/refactor-baseline/balance.json out/refactor-now/balance.json           # 何も出なければ一致
```

意図して変えた PR（PR 4 の 16 人以上など）以外で差が出たら、差を直すか、不具合の修正による差なら PR に書く。

## Review Focus

1. 2 本目の指: 1 本目の指でドラッグしている間に 2 本目で押しても、1 本目のドラッグは続き、2 本目は新しいジェスチャを始めない。重ねる物（札・一覧）を開いたときは、進んでいたドラッグ（一覧の縦送り・マップ操作）を終える → Task 7・Task 9 のテスト
2. 重ねる物を開いている間は、下の画面（ステージ一覧・マップ・結果の行）に入力が届かない → Task 7・Task 9 のテスト
3. セーブの書き込みが失敗する環境（`localStorage` が例外を投げる）でも先へ進め、`hasSave` は前の値を保つ → Task 7 のテスト
4. `?debug` の一時停止・コマ送り・スローは、戦闘の画面でだけ効き、会話や画面の切り替えは止めない → Task 9 のテスト
5. 縦に送れる一覧で、指がほとんど動かなければタップ、動けば送り（`TAP_SLOP` 共通）。送った後に押した位置が正しい枠に当たる → Task 17 のテスト

---

# PR 1: 確かめる仕組みと、層の向きの直し

### Task 1: 撮影用の時計と種（`?shot`）

**Files:**
- Create: `src/dev/shot-mode.ts`, `src/dev/shot-mode.test.ts`, `src/render/clock.ts`, `src/render/clock.test.ts`
- Modify: `src/main.ts`（種・ループ・`window.__shot`）、`src/render/draw.ts:106,712`（`performance.now()` → `nowMs()`）、`src/render/images.ts`（`allLoaded` を足す）

**Interfaces:**
- Produces:
  - `parseShotMode(search: string): ShotMode | null`、`type ShotMode = { seed: number }`。`?shot` が無ければ null。`?shot=123` なら seed 123、`?shot` だけなら seed 1
  - `nowMs(): number`、`setClock(fn: () => number): void`（既定は `performance.now()`）
  - `allLoaded(cache: ImageCache): boolean`
  - 撮影の時、`window.__shot = { ready(): boolean; step(frames: number): void }`。`step` は `update(FIXED_DT)` と `render()` を frames 回行い、仮の時計を `FIXED_DT` ずつ進める。`requestAnimationFrame` のループは回さない。`stageSeed` は `ShotMode.seed` に固定
  - `?shot` が無いときの動きは今と同じ

- [ ] **Step 1: テストを書く**（`shot-mode.test.ts`: `parseShotMode('')` → null、`'?shot'` → `{ seed: 1 }`、`'?shot=42'` → `{ seed: 42 }`、`'?shot=abc'` → null、`'?debug&shot=7'` → `{ seed: 7 }`。`clock.test.ts`: `setClock(() => 500)` の後 `nowMs()` が 500）
- [ ] **Step 2: `npx vitest run src/dev/shot-mode.test.ts src/render/clock.test.ts` が落ちることを確かめる**
- [ ] **Step 3: 実装する**（`main.ts` は `parseShotMode(window.location.search)` を見て分岐。仮の時計は `setClock` で差す）
- [ ] **Step 4: テストが通り、`npm test` と `npm run build` も通ることを確かめる**
- [ ] **Step 5: コミット** `feat: 撮影のために、種と時計を固定する ?shot を足す`

### Task 2: 全画面の撮影と画素の比べ

**Files:**
- Create: `tools/shots.ts`, `tools/shots-scenario.ts`, `tools/shots-compare.ts`, `src/dev/shot-compare.ts`, `src/dev/shot-compare.test.ts`
- Modify: `package.json`（`"shots": "vite-node tools/shots.ts --"`, `"shots:compare": "vite-node tools/shots-compare.ts --"`）、README「開発」

**Interfaces:**
- Consumes: Task 1 の `window.__shot`、`tools/cdp.ts` の `startDevServer`・`launchChrome`・`openPage`・`evaluate`・`waitFor`・`screenshot`、`src/engine/png-node.ts` の PNG の読み込み
- Produces:
  - `type ShotStep = { save: string } | { tap: Vec2 } | { drag: { from: Vec2; to: Vec2 } } | { step: number } | { shot: string }`（座標は論理座標。`save` は `tools/shots-scenario.ts` の中の名前付きセーブを `localStorage` に入れてページを読み直す）
  - `SCENARIO: ShotStep[]`。次の 15 枚を必ず撮る: `title`・`select`・`select-card`・`select-enemies`・`talk`・`placement`・`placement-card`・`sortie`・`battle`・`levelup`・`village`・`recruit`・`outro`・`result`・`defeat`。届きにくい画面（レベルアップ・村・加入・負け）は、名前付きセーブと固定のフレーム数で届かせる。セーブの中身とフレーム数は作り手が決める
  - `comparePixels(a: DecodedPng, b: DecodedPng): { sameSize: boolean; diffPixels: number }`
  - `npm run shots -- --out <dir>` は `<dir>/<名前>.png` を書く。CHROME が無ければ終了コード 2（`unit-view` と同じ扱い）
  - `npm run shots:compare -- <a> <b>`: 名前の集合が違う・大きさが違う・画素が違う画面を 1 行ずつ出し、1 つでもあれば終了コード 1、全部一致で 0

- [ ] **Step 1: テストを書く**（`shot-compare.test.ts`: 同じ画素 → `{ sameSize: true, diffPixels: 0 }`、1 画素だけ違う → `diffPixels: 1`、幅が違う → `sameSize: false`）
- [ ] **Step 2: 落ちることを確かめる** `npx vitest run src/dev/shot-compare.test.ts`
- [ ] **Step 3: 実装する**
- [ ] **Step 4: テストが通ることを確かめる**
- [ ] **Step 5: 決まった結果になることを確かめる**: `npm run shots -- --out out/shots-a` と `--out out/shots-b` を流し、`npm run shots:compare -- out/shots-a out/shots-b` が 0 で終わる。15 枚を開いて、名前どおりの画面かを目で確かめる
- [ ] **Step 6: コミット** `feat: 全画面を撮って画素で比べる道具を足す`
- [ ] **Step 7: 比べる元を作る**: このコミットで `npm run shots -- --out out/refactor-baseline/shots` と `npm run balance -- --seeds 3 --through --json out/refactor-baseline/balance.json`。`balance.json` を 2 回作って `cmp` が一致することも確かめる。このコミットのハッシュを `HANDOVER.md` の経緯メモに「比べる元」として書く（コミットは Task 6 と一緒でよい）

### Task 3: 進行の規則を `src/save/progression.ts` へ

**Files:**
- Create: `src/save/progression.ts`（`src/ui/flow.ts` の中身）, `src/save/progression.test.ts`（`src/ui/flow.test.ts` を移す）
- Delete: `src/ui/flow.ts`, `src/ui/flow.test.ts`
- Modify: `flow` を import している `src/main.ts`・`src/core/balance-measure.ts`・`src/ui/result-text.ts`・`src/ui/result-text.test.ts`・`src/ui/screens.ts`・`src/ui/select-tap.ts`・`src/ui/stat-card.ts`

**Interfaces:**
- Produces: `isStageUnlocked`・`hasReadIntro`・`canSkipIntro`・`markIntroRead`・`applyStageClear`・`type XpGain`・`type ClearRecord`・`type StageResult` を `src/save/progression.ts` から（名前・引数は今のまま）

- [ ] **Step 1: ファイルを移し、import を付け替える**（`git mv` を使う）
- [ ] **Step 2: `npm test` と `npm run build` が通ることを確かめる**
- [ ] **Step 3: コミット** `refactor: 進行の規則を画面の層からセーブの層へ移す`

### Task 4: 難易度の測定を `src/balance/` へ、層の向きをテストで守る

**Files:**
- Move: `src/core/balance.ts` → `src/balance/bot.ts`、`balance-measure.ts` → `measure.ts`、`balance-party.ts` → `party.ts`、`balance-args.ts` → `args.ts`、`balance-hits.ts` → `hits.ts`（それぞれの `*.test.ts`・`balance.slow.test.ts` → `bot.slow.test.ts` も）
- Create: `src/layers.test.ts`
- Modify: `tools/balance.ts`・`tools/balance-report.ts`・`tools/hits.ts`・`src/engine/stage-limits.test.ts`、README「構成」・CLAUDE.md（パスが出る所）、vitest の設定で `*.slow.test.ts` を除いている所（パスの形が変わらないことを確かめる）

**Interfaces:**
- Produces: `src/layers.test.ts` が、`*.test.ts` を除くすべての `src/**/*.ts` の import を `typescript` の `ts.preProcessFile(text).importedFiles` で読み、次の向きの違反を 1 件ずつ出して落ちる
  - `engine` → `core`・`save`・`balance`・`ui`・`render`・`screens`・`dev` を import しない
  - `core` → `save`・`balance`・`ui`・`render`・`screens`・`dev` を import しない
  - `save` → `balance`・`ui`・`render`・`screens`・`dev` を import しない
  - `balance` → `ui`・`render`・`screens`・`dev` を import しない
  - `render` → `screens`・`dev` を import しない
  - （`ui` は PR 2 で `screens`・`shared` に置き換わる。PR 2 の Task 12 で表を最終の形に直す）

- [ ] **Step 1: `src/layers.test.ts` を書く**
- [ ] **Step 2: 落ちることを確かめる**（`core/balance-measure.ts` → `save` などが出る）
- [ ] **Step 3: ファイルを移し、import を付け替える**
- [ ] **Step 4: `npm test`・`npm run test:full`・`npm run build` が通ることを確かめる。`render` → `ui` の違反が出たら、使っている物を `render` か `core` へ移して直す**
- [ ] **Step 5: 比べる手順を流し、差が 0 であることを確かめる**
- [ ] **Step 6: コミット** `refactor: 難易度の測定をゲーム本体から分け、層の向きをテストで守る`

### Task 5: PR 1 を出す

- [ ] **Step 1: `npm run unit-view` が通ることを確かめる**
- [ ] **Step 2: `HANDOVER.md` の進捗を「工程 1 ← 今ここ」の形に直す（工程: 1 PR 1 / 2 PR 2 / 3 PR 3 / 4 PR 4）。段階は「実装（18 タスク中 5）」**
- [ ] **Step 3: push して develop 向けの PR を作る。「確かめたこと」に比べる手順の結果（画面 15 枚の差 0・測定の一致）を書く。依頼者にマージの合図を頼み、合図があるまで次へ進まない**

---

# PR 2: 画面ごとに分ける

### Task 6: `App` と `BattleSession` に状態をまとめる

`main.ts` の中のまま、ばらばらの `let`（約 25 個）を 2 つのまとまりへ移す。動きは変えない。

**Files:**
- Create: `src/screens/shared/app.ts`, `src/screens/shared/session.ts`, `src/screens/shared/scene.ts`, `src/screens/shared/test-app.ts`（テスト用の `App` を作る）
- Modify: `src/main.ts`

**Interfaces:**
- Produces:
  ```ts
  // scene.ts
  export type SceneId = 'title' | 'select' | 'talk' | 'placement' | 'battle' | 'levelup' | 'event' | 'outro' | 'result' | 'defeat';
  export type PointerIn = { p: Vec2; pointerId: number };
  export type Scene = {
    enter?(app: App): void;
    update?(app: App, dt: number, realDt: number): void;
    draw(app: App, ctx: CanvasRenderingContext2D, images: ImageCache): void;
    pointerDown?(app: App, ev: PointerIn): void;
    pointerMove?(app: App, ev: PointerIn): void;
    pointerUp?(app: App, ev: PointerIn): void;
    pointerCancel?(app: App, ev: PointerIn): void;
  };
  // app.ts
  export type Services = {
    storage: StorageLike; measure: Measure; capture(pointerId: number): void;
    seed(): number; debug: boolean; debugClock: DebugClock;
  };
  export type App = {
    reg: Registry; save: SaveData; hasSave: boolean; scene: SceneId;
    session: BattleSession | null; overlay: Overlay | null;
    select: { scrollY: number; drag: { pointerId: number; startY: number; startScrollY: number } | null };
    result: { gains: XpGain[]; clear: ClearRecord } | null;
    retryStart: { stageId: string; sortie: string[]; positions: Map<string, Vec2> } | null;
    services: Services;
  };
  export function createApp(reg: Registry, loaded: SaveData | null, services: Services): App;
  export function goTo(app: App, id: SceneId): void;      // app.scene を替え、その Scene の enter を呼ぶ
  export function persist(app: App): void;                // writeSave し、成功したら hasSave = true（失敗しても前の値を保つ）
  // session.ts
  export type BattleSession = {
    stageIndex: number; stageId: string; seed: number; battle: BattleState;
    escorts: Set<string>; selected: string | null; pendingSkill: string | null;
    pointerStart: PointerStart | null; dragMap: Vec2 | null;
    commands: SimCommand[]; accumulator: number; levelUps: LevelUpEvent[];
    talk: TalkState | null; eventTalkIsRecruit: boolean;
    effects: EffectState; anim: AnimStore; speech: SpeechState; fallen: FallenState;
  };
  export function beginStage(app: App, index: number, retry: boolean): void; // 今の beginStage と同じ。種は services.seed()
  // test-app.ts
  export function makeTestApp(opts?: { save?: SaveData; failWrites?: boolean }): App; // 本物の registry、メモリの storage、measure は 1 文字 10px、seed は 1
  ```
  （型の細部は作り手が直してよい。後のタスクはこの名前を使う）

- [ ] **Step 1: 型と関数を作り、`main.ts` の状態をそれへ移す**（`main.ts` の `phase` は `app.scene` になる）
- [ ] **Step 2: `npm test`・`npm run build`・比べる手順が通ることを確かめる**
- [ ] **Step 3: コミット** `refactor: 画面をまたぐ状態を App と BattleSession にまとめる`

### Task 7: タイトル・ステージ選択・結果・負けの画面と、重ねる物の層

**Files:**
- Create: `src/screens/title/scene.ts`・`view.ts`、`src/screens/select/scene.ts`・`view.ts`、`src/screens/result/scene.ts`・`view.ts`、`src/screens/defeat/scene.ts`・`view.ts`、`src/screens/shared/overlay-layer.ts`（`openOverlay`・`tapOverlay`・`drawOverlay`・`decideSortie`・`sortieCard`）、`src/screens/shared/scenes.ts`（`SCENES: Record<SceneId, Scene>`）、各 `scene.test.ts`
- Modify: `src/main.ts`（この 4 画面は `SCENES` に渡す。残りの画面は Task 8・9 まで今の分岐のまま）

**Interfaces:**
- Consumes: Task 6 の `App`・`goTo`・`persist`・`beginStage`・`makeTestApp`
- Produces: `titleScene`・`selectScene`・`resultScene`・`defeatScene: Scene`。`openOverlay(app: App, o: Overlay): void`（`app.select.drag`・`session.pointerStart`・`session.dragMap` を null にする）、`tapOverlay(app: App, p: Vec2): void`、`drawOverlay(app: App, ctx, images): void`

- [ ] **Step 1: テストを書く**（`makeTestApp` を使い、`pointerDown`/`pointerUp` を論理座標で呼ぶ）
  - タイトル: `BTN.titleNew` を押す → `scene === 'select'`、`save` が `newSave(reg)` と等しい、storage に書かれた。`hasSave === false` で `BTN.titleContinue` を押す → `scene === 'title'` のまま
  - タイトル: `failWrites: true` で `BTN.titleNew` → `scene === 'select'`、`hasSave` は前の値のまま
  - 選択: ステージ 1 の枠の中で押して同じ所で離す → `scene === 'talk'`（ステージ 1 には開始の会話がある）、`session.stageId === 'stage1'`
  - 選択: `STAGE_LIST_VIEW` の中で押して `TAP_SLOP + 1` 上へ動かして離す → `scene === 'select'` のまま、`select.scrollY` が変わった（ステージ数が見える範囲を超えるとき）
  - 選択: `rosterSlot(0)` を押す → `overlay.kind === 'card'`。そのまま `STAGE_LIST_VIEW` の中を押して離しても `scene === 'select'` で、ステージは始まらない（重ねる物が入力を止める）
  - 選択: 一覧を縦送りしている途中に `openOverlay` → `select.drag === null`
  - 結果: `BTN.next` → `scene === 'select'`、`select.scrollY === 0`、`overlay === null`
  - 負け: `BTN.retry` → `session.battle` の仲間の `defId` と位置が `retryStart` と同じ。`BTN.toSelect` → `scene === 'select'`
- [ ] **Step 2: 落ちることを確かめる**
- [ ] **Step 3: 実装する**（`view.ts` には `screens.ts` の該当する `draw*` を移す。`screens.ts` にしか無い共通の部品は Task 11 で整理するので、ここでは import してよい）
- [ ] **Step 4: テスト・`npm run build`・比べる手順が通ることを確かめる**
- [ ] **Step 5: コミット** `refactor: タイトル・ステージ選択・結果・負けを画面の部品に分ける`

### Task 8: 会話の画面（開始・村/加入・終わり）

**Files:**
- Create: `src/screens/talk/scene.ts`・`view.ts`・`scene.test.ts`。`src/ui/talk.ts`（+テスト）を `src/screens/talk/talk-state.ts` へ移す
- Modify: `src/main.ts`、`src/screens/shared/scenes.ts`

**Interfaces:**
- Produces: `talkScene`（`'talk'`）・`eventScene`（`'event'`）・`outroScene`（`'outro'`）。1 つの作り方 `makeTalkScene(cfg: { canSkip(app: App): boolean; onDone(app: App): void }): Scene` から作る。`canSkip` は、開始 = `canSkipIntro`、村/加入 = 常に false、終わり = クリア済みのステージ。`onDone` は、開始 = 既読を記録して `persist` → `'placement'`、村 = レベルアップの待ちがあり加入の予約が無ければ `'levelup'`・無ければ `'battle'`、加入 = `completeRecruit` → 待ちがあれば `'levelup'`・無ければ `'battle'`、終わり = `applyStageClear` → `persist` → `'result'`

- [ ] **Step 1: テストを書く**
  - 開始の会話を最後まで押す → `scene === 'placement'`、`save.readIntroStageIds` に `'stage1'`、storage に書かれた
  - 未読のステージで `BTN.skip` を押す → 1 行進むだけ（飛ばさない）。既読で `canSkipIntro` が真なら `BTN.skip` で `'placement'`
  - 開始の会話が空のステージ → `beginStage` の直後に `scene === 'placement'`
  - 終わりの会話を最後まで押す → `scene === 'result'`、`app.result` が入り、`save.clearedStageIds` にそのステージ
- [ ] **Step 2〜5: 落ちる → 実装 → 通る（テスト・ビルド・比べる手順）→ コミット** `refactor: 会話の画面を 1 つの作り方で分ける`

### Task 9: 配置・戦闘・レベルアップの画面と、マップの操作

**Files:**
- Create: `src/screens/placement/scene.ts`・`view.ts`、`src/screens/battle/scene.ts`・`view.ts`、`src/screens/levelup/scene.ts`・`view.ts`、`src/screens/shared/map-pointer.ts`（`beginMapPointer`・`endMapPointer`・`drawDragPreview` の呼び出し）、各 `scene.test.ts`
- Modify: `src/main.ts`（ここで `switch (phase)` はすべて無くなる）、`src/screens/shared/scenes.ts`

**Interfaces:**
- Produces: `placementScene`・`battleScene`・`levelupScene: Scene`。`battleScene.update` は今の `update` の戦闘の部分（固定 dt の積み上げ・`nextInterrupt`・勝ち負けの判定）を持つ。`?debug` の時間の扱い（`simDt`・`timeScale`）は `battleScene.update` の中だけで行う

- [ ] **Step 1: テストを書く**
  - 配置: `START_BTN`（出撃を選べないステージは `MESSAGE_BAR`）を押す → `scene === 'battle'`、`save.sortie` が場の仲間の `defId`、`app.retryStart.stageId` がそのステージ
  - 配置: 顔の枠 `portraitSlot(0)` を押す → `overlay.kind === 'card'`。開いている間にマップを押しても仲間は動かない
  - 配置: 1 本目の指で仲間を押している間に、2 本目の指（別の `pointerId`）で押す → `session.pointerStart.pointerId` は 1 本目のまま
  - 戦闘: `session.battle.phase = 'victory'` にして `update` → 終わりの会話があれば `scene === 'outro'`、無ければ `'result'`
  - 戦闘: `session.battle.phase = 'defeat'` にして `update` → `scene === 'defeat'`
  - 戦闘: `session.levelUps` に 2 件入れて `scene = 'levelup'`、2 回押す → 1 回目は `'levelup'` のまま、2 回目で `'battle'`
  - 戦闘: `services.debug = true` で一時停止中、会話の画面の `update` は `tickTalk` を進める（会話は止まらない）
- [ ] **Step 2〜5: 落ちる → 実装 → 通る（テスト・ビルド・比べる手順）→ コミット** `refactor: 配置・戦闘・レベルアップを画面の部品に分け、main.ts を起動とループだけにする`

### Task 10: `main.ts` を起動とループだけにする

**Files:**
- Modify: `src/main.ts`

- [ ] **Step 1: `main.ts` に残すのは、キャンバスの大きさ合わせ（`resize`・`watchDpr`）・読み込みの失敗の画面・`createApp`・ポインタの受け口（論理座標に直して `SCENES[app.scene]` へ渡す）・ループ（`?shot` の分岐を含む）だけにする。目安 150 行以下**
- [ ] **Step 2: テスト・ビルド・比べる手順が通ることを確かめる**
- [ ] **Step 3: コミット** `refactor: main.ts を起動とループだけにする`

### Task 11: 画面の描画の部品を整理し、重複を除く

**Files:**
- Create: `src/screens/shared/widgets.ts`（`panel`・`button`・`clear`・`INK`・`PANEL`・`FALLBACK_DEF`）、`src/screens/shared/hud.ts`（配置・戦闘・レベルアップが使う `drawBottomBar`・`drawSpeechBar`・`drawFallenBanner`）
- Delete: `src/ui/screens.ts`
- Modify: 各 `view.ts`、`src/render/draw.ts`（`FALLBACK_DEF`・`defOf` を共通の物に）、`src/ui/stat-card.ts`（`defOf`）

**Interfaces:**
- Produces: `fallbackDef(name: string)`（または `FALLBACK_DEF`）と `defOrFallback(reg: Registry, defId: string)` を 1 か所に。置き場所は `render` と `screens` の両方から使えるよう `src/render/` 側（`render` は `screens` を import できないため）

- [ ] **Step 1: `screens.ts` の残りを各 `view.ts`・`widgets.ts`・`hud.ts` へ移し、`screens.ts` を消す**
- [ ] **Step 2: 同じ定義・ほぼ同じ関数を探して 1 つにする**（`grep` で `FALLBACK_DEF`・`defOf`・同じ色の定数など。見つけた物はコミットの本文に並べる）
- [ ] **Step 3: テスト・ビルド・比べる手順が通ることを確かめる**
- [ ] **Step 4: コミット** `refactor: 画面の描画を画面ごとに分け、重複を除く`

### Task 12: 画面の補助を画面のフォルダへ、`src/ui/` をなくす

**Files:**
- Move: 1 つの画面だけが使う `src/ui/*.ts`（とテスト）をその画面のフォルダへ（例 `select-tap` → `screens/select/`、`interrupts`・`levelup`・`fallen`・`speech` → `screens/battle/` か `shared/`、`result-text`・`clear-time` → `screens/result/`、`objective-text` → 使う画面へ）。2 つ以上の画面が使う物（`layout`・`hit`・`input`・`scroll`・`stat-card`・`overlay`・`card-view`・`debug` など）は `src/screens/shared/` へ
- Split: `src/ui/layout.ts` の画面ごとの位置（`stageSlot`・`rosterSlot`・`resultSlot`・`SORTIE_*` など）は、使う画面のフォルダの `layout.ts` へ。共通の物（`LOGICAL` の大きさ・`BOTTOM_PANEL_Y`・`portraitSlot` など）は `src/screens/shared/layout.ts`
- Modify: `src/layers.test.ts` の表を最終の形にする（`ui` を消し、`screens` は何を import してもよいが、`core`・`engine`・`save`・`balance`・`render` は `screens` を import しない。`scene.ts` は DOM を参照しない（`window`・`document`・`localStorage` の文字が無いことも見る））、README「構成」を `src/screens/` の形に書き直す

- [ ] **Step 1: 移す。`src/ui/` を空にして消す**
- [ ] **Step 2: `src/layers.test.ts` を直し、通ることを確かめる**
- [ ] **Step 3: テスト・`npm run test:full`・ビルド・比べる手順が通ることを確かめる**
- [ ] **Step 4: コミット** `refactor: 画面の補助を画面ごとのフォルダへ移し、src/ui をなくす`

### Task 13: PR 2 を出す

- [ ] **Step 1: `npm run unit-view` が通ることを確かめる**
- [ ] **Step 2: 進捗の欄を直す（工程 2 ← 今ここ、「実装（18 タスク中 13）」）**
- [ ] **Step 3: push して PR を作る。比べる手順の結果、途中で直した不具合（あれば）を書く。マージの合図を待つ**

---

# PR 3: 戦闘の描画とデータの決まりの確認を分ける

### Task 14: `draw.ts` を分ける

**Files:**
- Create: `src/render/battle/draw-battle.ts`（`drawBattle` と順番）、`terrain.ts`（地形・訪れた村・明かり）、`units.ts`（ユニット・`drawUnitFigure`・HP バー・倒れた姿・絆・ハート・`UNIT_R`・`FLYING_LIFT`）、`marks.ts`（説得・警戒・勝ちの目印・護衛・`drawGoalMarkers`）、`fx-draw.ts`（飛翔体・`drawEffects`）、`top-bar.ts`（上の帯・札・波の警告）、`drag-preview.ts`、`debug-overlay.ts`
- Delete: `src/render/draw.ts`
- Modify: import している所（`src/main.ts` から移った各画面・`src/dev/unit-view.ts` など）

- [ ] **Step 1: 分けて import を付け替える。`draw.ts` を消す**
- [ ] **Step 2: テスト・ビルド・`npm run unit-view`・比べる手順が通ることを確かめる**
- [ ] **Step 3: コミット** `refactor: 戦闘の描画を、地形・ユニット・目印・演出・上の帯に分ける`

### Task 15: `schema.ts` を分ける

**Files:**
- Create: `src/engine/schema/validate.ts`（`Ctx`・`makeCtx`・`require*`・`finish`・`Validated`・`ValidationError`）、`base.ts`（`StatKey`・`Vec2`・`AttackKind`・`ATTACK_KINDS`・`CELL_PX`・`STAT_KEYS`）、`sprites.ts`（`MapAnim`・`MapSheet`・`Sprites`・読み取り）、`units.ts`（`UnitDef`・`EnemyDef`・`NpcDef`・`StatGrowth`・検証）、`data-files.ts`（技・絆・セリフ・成長）、`stage-map.ts`（マップの行・凡例・明かり・タイルの速さの定数）、`stage-rules.ts`（勝ち・負けの条件・AI・配置・波）、`stage-events.ts`（会話の行・加入・説得・村）、`stage.ts`（`StageDef`・`ParTimes`・`validateStageDef`）
- Delete: `src/engine/schema.ts`
- Modify: import している 38 ファイル、README「コードが要るもの」（新しい勝敗条件・AI を足すときのファイル名）

- [ ] **Step 1: 分けて import を付け替える。`schema.ts` を消す**（中身は変えない。分け方は作り手が直してよいが、「新しい勝敗条件は `stage-rules.ts`、新しい AI は `stage-rules.ts` と `core/ai.ts`」のように README に 1 行で書ける形にする）
- [ ] **Step 2: テスト・ビルド・比べる手順が通ることを確かめる**
- [ ] **Step 3: コミット** `refactor: データの決まりの確認を種類ごとに分ける`
- [ ] **Step 4: 進捗の欄を直し（工程 3 ← 今ここ、「実装（18 タスク中 15）」）、push して PR 3 を作る。マージの合図を待つ**

---

# PR 4: 仲間の人数の上限をなくす・正典を直す

### Task 16: 縦に送れる仲間の一覧の見本を見せる

- [ ] **Step 1: ステージ選択の仲間一覧と出撃の一覧を、18 人のときに縦に送れる見本を、Artifact の押せるページで作る**（今の配置と色に合わせる。送れることを示す印・端で止まる・出撃の一覧の断りの文と「決める」との並びを入れる。15 人のときの見た目も並べる）
- [ ] **Step 2: 依頼者に見せ、承認を得る。直しが出たら見本を直して見せ直す。承認まで Task 17 へ進まない**

### Task 17: 仲間の一覧を縦に送れるようにし、上限をなくす

**Files:**
- Modify: `src/screens/select/layout.ts`（`rosterSlot`）・`scene.ts`・`view.ts`、出撃の一覧（`sortieSlot`・`SORTIE_*`・`overlay-layer.ts`・`card-view` の描画）、`src/engine/limits.ts`・`src/engine/registry.ts`（`MAX_MEMBERS` と 15 人の確認を消す）、`src/dev/shot-mode.ts`（`?shot&allies=18` で、撮影のときだけ既存の仲間の定義を写して 18 人にする）、`tools/shots-scenario.ts`（18 人の `select`・`sortie` を足す）
- Test: `src/screens/select/scene.test.ts`、`src/screens/select/layout.test.ts`、出撃の一覧のテスト、`src/engine/registry.test.ts`

**Interfaces:**
- Produces: `rosterSlot(index: number, scrollY: number): Rect`、`rosterScrollMax(count: number): number`、`sortieSlot(index: number, scrollY: number): Rect`、`sortieScrollMax(count: number): number`。縦送りの状態は `app.select.rosterScroll`・出撃の一覧の `Overlay` の中に持つ。タップと送りの判定は `isTap`（`TAP_SLOP`）を使う

- [ ] **Step 1: テストを書く**
  - `rosterScrollMax(15) === 0`、`sortieScrollMax(15) === 0`。15 人以下では `rosterSlot(i, 0)` が今の式と同じ値（i = 0..14）
  - `rosterScrollMax(18) > 0`。`rosterSlot(15, rosterScrollMax(18))` が一覧の見える範囲の中に入る
  - 18 人で一覧を `TAP_SLOP + 1` 以上動かして離す → 札は開かない、送りの量が変わる。送った後に 16 人目の枠の位置で押して離す → 16 人目の札が開く
  - 出撃の一覧で 18 人のとき、送った後に 17 人目の枠を押す → その仲間が入る/外れる。「決める」は送りに関係なく押せる
  - `buildRegistry` が 16 人以上の仲間（`roster` と加入しうる仲間の合計）で失敗しない
- [ ] **Step 2: 落ちることを確かめる**
- [ ] **Step 3: 見本どおりに実装する**
- [ ] **Step 4: テスト・ビルド・比べる手順を流す。15 人の画面は差 0、足した 18 人の画面は見本と見比べる**
- [ ] **Step 5: コミット** `feat: 仲間の一覧を縦に送れるようにし、仲間の人数の上限をなくす`

### Task 18: 正典を直し、PR 4 を出す

**Files:**
- Modify: `README.md`、`CLAUDE.md`、`HANDOVER.md`

- [ ] **Step 1: README「コンテンツの足しかた」を、項目ごとに見出し（`###`）と箇条で書き直す。中身（決まり・数値・テストが見ること）は 1 つも落とさない。「仲間は最大 15 人」の記述は消す**
- [ ] **Step 2: README に「画面を直すときに見るファイル」の表を足す（画面ごとに `src/screens/<画面>/` の `scene.ts`・`view.ts`・`layout.ts` と、共通の部品の置き場所）**
- [ ] **Step 3: README「構成」・CLAUDE.md の開発コマンド（`npm run shots`・`shots:compare` を足す）を今の形にする**
- [ ] **Step 4: `npm test`・`npm run test:full`・`npm run build`・`npm run unit-view`・比べる手順が通ることを確かめる**
- [ ] **Step 5: 進捗の欄を `段階: 完了` にし、次にやることを「依頼者が develop のプレビューを通しで遊んで確かめる」にする。台帳を `docs/superpowers/ledgers/` に写す**
- [ ] **Step 6: コミット・push して PR 4 を作る。マージの合図を待つ**
