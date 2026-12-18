# バランスの作り直し 工程 1（バランステストの作り直し） Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** バランステストを、ランダムな編成・想定レベル・戦闘の長さで測り、GitHub Actions で明示的に始めたときだけ並べて流せるものに作り直す。

**Architecture:** 計測の純ロジックは `src/core/balance.ts`（ボット・1 戦）と、新しい `src/core/balance-party.ts`（ランダムな編成と想定レベルのセーブ）・`src/core/balance-measure.ts`（ステージごとの測定・通し・集計・表）に分ける。CLI は生の結果を JSON に書けるようにし、`tools/balance-report.ts` が JSON を集計して表と合否を出す。GitHub Actions のワークフロー `balance.yml`（`workflow_dispatch` だけ）が、ステージごと・通しのシードの束ごとに並べて動かし、最後に集計する。

**Tech Stack:** TypeScript, Vitest, vite-node, GitHub Actions

**Spec:** `docs/superpowers/specs/2026-12-12-balance-overhaul-design.md`

## Global Constraints

- コミットは Conventional Commits ＋ 日本語の要約（漢字仮名交じり）
- ゲームの決まり（sim・戦闘）を変えない。この工程で変えるのは測る道具と `expectedLevel` のデータだけ。`npm run balance` の結果以外で、ゲームの動きが変わってはいけない
- 計測は決定的: 同じ引数・同じシードなら同じ結果。乱数は `src/core/rng.ts` の `makeRng`・`nextFloat` だけを使う
- 1 戦の上限 `BATTLE_TIME_LIMIT` は 900 秒
- 編成: 外せない仲間（`lockedIds`）とそのステージの説得役（`stage.persuasions[].persuader`。候補にいるときだけ）を必ず入れ、残りは候補からシードで選び、`MAX_PARTY`（8）まで埋める。候補が 8 人未満なら全員。挑み直しは同じ編成
- 帯（この工程では仮。工程 2〜4 で依頼者と決め直す）: 想定レベルの 1 回目の勝率 80〜100%、想定 −2 の 1 回目の勝率 35〜65%、クリアの秒の中央値 180〜300 秒、時間切れの割合 0〜5%
- 想定 −2 が 1 未満になるステージ（想定レベル 1〜2）は、想定 −2 を測らず、表は `-`、判定にも使わない
- 遊び直しの回数: 上限 10。届かなければ「10 超」。ステージ 1 は測らない
- `npm test` を遅くしない。ステージ全部を遊ばせるテストは `*.slow.test.ts` に置き、そこも 1〜2 ステージに絞る
- GitHub Actions の外部アクションは、`deploy.yml` と同じくコミットの SHA で固定する（`# vX.Y.Z` のコメント付き）
- 正典（README.md・CLAUDE.md）を最後のタスクで今の動きに直す。`docs/superpowers/` のログは直さない

## Review Focus

1. 説得役がまだ仲間にいない（候補にいない）ステージ → 強制せず、編成は普通に選ばれる（Task 4 のテスト）
2. 候補が 8 人未満のステージ（ステージ 1 は 4 人） → 全員が出る（Task 4 のテスト）
3. 想定レベルが 1〜2 のステージで −2 を測ろうとする → 測らず `-`、判定外（Task 6 のテスト）
4. CLI に存在しないステージ ID・不正なシード数を渡す → 終了コード 2 と使い方の表示（Task 8 のテスト）
5. 集計に渡した JSON の一部が欠けている・壊れている → 黙って少ない数で集計せず、終了コード 2 と、どのファイルかを出す（Task 8 のテスト）

---

### Task 1: 経路の計算を使い回して速くする

**Files:**
- Modify: `src/core/field.ts`（`computeFlowField`）
- Test: `src/core/field.test.ts`

**Interfaces:**
- Produces: `computeFlowField(grid: Grid, goal: Vec2): FlowField` は、同じ `grid`（オブジェクトとして同じ）と同じゴールのマスに対し、同じ `FlowField` オブジェクトを返す（`WeakMap<Grid, Map<number, FlowField>>` で覚える）。返した `dist` は呼び手が書き換えない（今も書き換えている所はない。確かめてから入れる）

- [ ] **Step 1: 基準の表を取る**（変更前）

Run: `npm run balance -- 2 > /tmp/claude-1000/balance-before.txt`
Expected: 表が出る（約 30 秒）

- [ ] **Step 2: 失敗するテストを書く**

```ts
it('同じ grid・同じゴールのマスなら同じ FlowField を返す', () => {
  const grid = makeGrid(/* 既存のテストの小さいマップ */);
  const a = computeFlowField(grid, { x: 16, y: 16 });
  const b = computeFlowField(grid, { x: 20, y: 10 }); // 同じマス
  expect(b).toBe(a);
});
it('別の grid とは共有しない', () => {
  expect(computeFlowField(gridA, p)).not.toBe(computeFlowField(gridB, p));
});
```

- [ ] **Step 3: 失敗を確かめる** — Run: `npx vitest run src/core/field.test.ts` / Expected: 1 件目が FAIL
- [ ] **Step 4: `computeFlowField` に覚えておく仕組みを入れる**。歩けないマス・マップ外のゴール（空の field を返す場合）も覚えてよい
- [ ] **Step 5: テストと表の一致を確かめる**

Run: `npx vitest run src/core/field.test.ts && npm run balance -- 2 > /tmp/claude-1000/balance-after.txt && diff /tmp/claude-1000/balance-before.txt /tmp/claude-1000/balance-after.txt`
Expected: テストが PASS、diff の出力なし。所要時間を前後で書き留める（報告に使う）

- [ ] **Step 6: さらに速くできるかを測る**（任意）。`node --cpu-prof --cpu-prof-dir=<scratch> node_modules/vite-node/vite-node.mjs tools/balance.ts -- 2` で、見えるかの判定（`hasLineOfSight`）が上位なら、結果を変えない範囲で軽くする。手を入れたら Step 5 の diff をもう一度通す
- [ ] **Step 7: `npm test` を流し、コミット** — `git commit -m "perf: 同じマスへの経路の計算を使い回す"`

---

### Task 2: 突っ込み・急ぎ・育てた場合の測定をやめ、1 戦の上限を 900 秒にする

**Files:**
- Modify: `src/core/balance.ts`（`RushKind`・`RUSH_KINDS`・`pickRushers`・`rushCommands`・`runRush`・`RUSH_SEEDS`・`RUSH_SKILL_NEAR`・`GROWN_LEVEL_BOOST`・`boostLevels`・`GROWN_BAND`・`isOutOfBandGrown` と、`StageRun`・`StageStat`・`formatTable` のそれらの欄を消す。`BATTLE_TIME_LIMIT = 900`）
- Modify: `src/core/balance.test.ts`・`src/core/balance.slow.test.ts`（消した物のテストを消す）

**Interfaces:**
- Produces: `BATTLE_TIME_LIMIT = 900`。`runBattle`・`botCommands`・`goalSafeDest`・`walkableSafeDest`・`routeAvoidingGoal`・`playThrough`・`measure` は残る（Task 6・7 で作り替える）

- [ ] **Step 1: 消す物と、そのテストを消す**。`describe('1 人の突っ込みと全員の急ぎ')`・`describe('boostLevels')`・育てた場合のテストを消す。`NO_RUSH` などの残りの補助も片付ける
- [ ] **Step 2: `BATTLE_TIME_LIMIT` を 900 にする**
- [ ] **Step 3: 確かめる** — Run: `npm test && npm run build` / Expected: PASS
- [ ] **Step 4: コミット** — `git commit -m "refactor: 突っ込み・急ぎ・育てた場合の測定をやめ、1 戦の上限を 900 秒にする"`

---

### Task 3: ステージの想定レベル `expectedLevel`

**Files:**
- Modify: `src/engine/schema.ts`（`StageDef` に `expectedLevel: number`。`requireNumber(ctx, 'expectedLevel', o.expectedLevel, { min: 1, int: true })`、必須）
- Modify: `assets/stages/stage1.json`〜`stage10.json`
- Modify: `src/engine/registry.test.ts` などのステージの雛形（必須の欄が増えるため）
- Test: `src/engine/stage-limits.test.ts`

**Interfaces:**
- Produces: `StageDef.expectedLevel: number`（そのステージに挑むときの、出撃する仲間の平均レベルの目安）

仮の値（今の通しの平均レベルから置いた。工程 4 で決め直す）:

| stage1 | stage2 | stage3 | stage4 | stage5 | stage6 | stage7 | stage8 | stage9 | stage10 |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 3 | 5 | 6 | 8 | 9 | 11 | 13 | 16 | 18 |

- [ ] **Step 1: 失敗するテストを書く**（`stage-limits.test.ts`、`enemyLevel` のテストの隣）

```ts
it('expectedLevel は遊ぶ順に下がらない', () => {
  // enemyLevel のテストと同じ形で、reg.stages の隣どうしを比べる
});
```
あわせて `schema` のテストに「`expectedLevel` が無い・0・小数ならエラー」を 1 件足す

- [ ] **Step 2: 失敗を確かめる** — Run: `npx vitest run src/engine` / Expected: FAIL
- [ ] **Step 3: スキーマとデータを足す**（各 JSON の `enemyLevel` の次の行に `"expectedLevel": N,`）
- [ ] **Step 4: 確かめる** — Run: `npm test && npm run build` / Expected: PASS
- [ ] **Step 5: コミット** — `git commit -m "feat: ステージに想定レベル expectedLevel を足す（値は仮）"`

---

### Task 4: ランダムな編成

**Files:**
- Create: `src/core/balance-party.ts`
- Modify: `src/core/balance.ts`（`runBattle` に編成を渡せるようにする）
- Test: `src/core/balance-party.test.ts`、`src/core/balance.test.ts`

**Interfaces:**
- Consumes: `sortieCandidates(reg, stage, members)`・`lockedIds(stage)`（`src/core/sortie.ts`）、`MAX_PARTY`、`makeRng`・`nextFloat`
- Produces:
  - `randomSortie(reg: Registry, stage: StageDef, members: readonly string[], seed: number): string[]` — 返す並びは `sortieCandidates` の並び。必ず入る人（locked、候補にいる説得役）を先に取り、残りの候補をシードで並べ替えて `MAX_PARTY` まで足す
  - `runBattle(reg, stage, party, seed, sortie?: readonly string[]): BattleOutcome` — `sortie` を `createBattleState` の第 5 引数へそのまま渡す。省略時は今と同じ（自動の決め方）

- [ ] **Step 1: 失敗するテストを書く**（`balance-party.test.ts`）

```ts
it('候補が 8 人未満なら全員（ステージ 1 は 4 人）', () => {
  expect(randomSortie(reg, stage('stage1'), [], 1).sort()).toEqual(['gau', 'ines', 'mist', 'roran']);
});
it('8 人まで埋め、重複がなく、候補の中だけ', () => { /* 仲間を 11 人以上にした members で 8 人、Set の大きさ 8、全員が sortieCandidates に含まれる */ });
it('説得役が候補にいれば必ず入る', () => { /* ステージ 6 の persuader を、全シード 1..20 で含む */ });
it('説得役が候補にいなければ強制しない（例外を投げず 8 人まで選ぶ）', () => { /* persuader を members から外して呼ぶ */ });
it('同じシードなら同じ、シードが違えば顔ぶれが変わることがある', () => { /* 1..20 のうち 2 通り以上の顔ぶれが出る */ });
```
`balance.test.ts` に「`runBattle` に渡した編成で出撃する（`state.units` の味方の defId が渡した一覧と同じ。会話で加わる人を除く）」を足す

- [ ] **Step 2: 失敗を確かめる** — Run: `npx vitest run src/core/balance-party.test.ts src/core/balance.test.ts` / Expected: FAIL
- [ ] **Step 3: `randomSortie` を実装し、`runBattle` に `sortie` を足す**。並べ替えは Fisher–Yates（`runBattle` の開始位置の並べ替えと同じ書き方）
- [ ] **Step 4: 確かめる** — 同じコマンド / Expected: PASS
- [ ] **Step 5: コミット** — `git commit -m "feat: バランステストの編成をシードでランダムに選ぶ"`

---

### Task 5: 想定レベルのセーブ

**Files:**
- Modify: `src/core/balance-party.ts`
- Test: `src/core/balance-party.test.ts`

**Interfaces:**
- Consumes: `newSave(reg)`、`StageDef.expectedLevel`
- Produces:
  - `membersBefore(reg: Registry, stage: StageDef): string[]` — `stage` より前（`reg.stages` の並びで前）のステージの `joins`・`persuasions`・加入の村（`villages` の `effect.type === 'recruit'`）で加わる仲間の ID。ステージの並び → 各ステージ内は joins → 村 → persuasions の順、重複なし
  - `expectedSave(reg: Registry, stage: StageDef, level: number, seed: number): SaveData` — `newSave` をもとに、`members = membersBefore`、`clearedStageIds` = 前のステージ全部。仲間全員（`partyIds(reg, members)` の全員）のレベルを `level + d`（d はシードで −1・0・+1 から選ぶ）、下限 1・上限 `reg.growth.maxLevel`、経験値 0。`claimed` は空

- [ ] **Step 1: 失敗するテストを書く**

```ts
it('membersBefore: ステージ 1 は空、ステージ 3 には ally05（ステージ 2 の加入）が入る', () => { ... });
it('expectedSave: 仲間全員が level−1〜level+1、経験値 0、前のステージはクリア済み', () => { ... });
it('expectedSave: level 1 でも 1 を下回らず、maxLevel を超えない', () => { ... });
it('expectedSave: 同じシードなら同じ', () => { ... });
```

- [ ] **Step 2: 失敗を確かめる** — Run: `npx vitest run src/core/balance-party.test.ts` / Expected: FAIL
- [ ] **Step 3: 実装する**
- [ ] **Step 4: 確かめる** — 同じコマンド / Expected: PASS
- [ ] **Step 5: コミット** — `git commit -m "feat: 想定レベルのセーブを作る"`

---

### Task 6: ステージごとの測定と帯

**Files:**
- Create: `src/core/balance-measure.ts`（集計・帯・表はここへ移す。`balance.ts` にはボットと 1 戦だけを残す）
- Modify: `src/core/balance.ts`（`TARGET_BANDS`・`isOutOfBand*`・`formatTable`・`StageStat`・`measure`・`median` を移すか消す）
- Test: `src/core/balance-measure.test.ts`（帯・表の既存テストもここへ移す）

**Interfaces:**
- Consumes: `runBattle(..., sortie)`、`randomSortie`、`expectedSave`
- Produces:
  - `type StageTrial = { stageId: string; seed: number; result: 'victory' | 'defeat' | 'timeout'; seconds: number; deployed: number; survivors: number; below: 'victory' | 'defeat' | 'timeout' | null }`（`below` は想定 −2 の 1 回目。測らないときは null）
  - `trialStage(reg: Registry, stage: StageDef, seed: number): StageTrial` — 編成は `randomSortie(reg, stage, save.members, seed)`。想定レベル `expectedSave(reg, stage, stage.expectedLevel, seed)` と、`expectedLevel − 2 >= 1` のときだけ想定 −2 の `expectedSave(reg, stage, stage.expectedLevel - 2, seed)` で、同じ編成で 1 回ずつ戦う。戦いのシードは `seed * 100`（想定）と `seed * 100 + 1`（想定 −2）
  - `type StageStat = { stageId: string; name: string; trials: number; winRate: number; belowRate: number | null; medianSeconds: number; timeoutRate: number; avgSurvivors: number; avgDeployed: number }`（率は %。`medianSeconds` は想定レベルで勝った回の中央値。`avgSurvivors` は想定レベルで勝った回の平均）
  - `summarizeStage(stage: StageDef, trials: StageTrial[]): StageStat`
  - 帯: `WIN_BAND: [80, 100]`・`BELOW_BAND: [35, 65]`・`SECONDS_BAND: [180, 300]`・`TIMEOUT_BAND: [0, 5]`、`stageVerdict(s: StageStat): string[]`（外れた項目の名前の一覧。空なら帯の中。`belowRate` が null なら見ない）
  - `formatStageTable(stats: StageStat[]): string` — 列: ステージ・名前・想定Lv・回数・勝率(%)・想定−2(%)・クリア(秒)・時間切れ(%)・出撃(平均)・生き残り(平均)・判定

- [ ] **Step 1: 失敗するテストを書く**

```ts
it('summarizeStage: 勝率・時間切れの率・勝った回だけの秒の中央値', () => { /* 手で作った StageTrial 4 件で確かめる */ });
it('stageVerdict: 帯の端は中、外は項目名が出る', () => { /* winRate 80 は中、79.9 は外 など 4 つの帯それぞれ */ });
it('stageVerdict: belowRate が null なら想定−2 を見ない', () => { ... });
it('trialStage: 想定レベル 1 のステージは below が null', () => { /* stage1 */ });
it('trialStage: 同じ引数なら同じ結果', () => { /* stage2、時間がかかるなら slow へ */ });
it('formatStageTable: 想定−2 を測らない行は「-」、外れた行だけ判定が出る', () => { ... });
```

- [ ] **Step 2: 失敗を確かめる** — Run: `npx vitest run src/core/balance-measure.test.ts` / Expected: FAIL
- [ ] **Step 3: 実装する**（`trialStage` が 1 戦あたり重いときは、そのテストを `balance.slow.test.ts` へ）
- [ ] **Step 4: 確かめる** — Run: `npm test` / Expected: PASS
- [ ] **Step 5: コミット** — `git commit -m "feat: ステージごとに想定レベルから測り、戦闘の長さと時間切れも帯で見る"`

---

### Task 7: 通し（ランダムな編成）と遊び直しの回数

**Files:**
- Modify: `src/core/balance-measure.ts`（`playThrough` を `balance.ts` から移して作り替える）
- Test: `src/core/balance-measure.test.ts`、`src/core/balance.slow.test.ts`

**Interfaces:**
- Consumes: `randomSortie`、`runBattle`、`applyStageClear`（`src/ui/flow.ts`）、`partyIds`
- Produces:
  - `type ThroughRun = { stageId: string; cleared: boolean; attempts: number; avgLevelOnArrival: number; replays: number | null }`（`avgLevelOnArrival` はそのステージに着いたときの仲間全員（`partyIds(reg, save.members)`）の平均レベル。`replays` は遊び直しの回数、10 を超えたら 11、ステージ 1 は null）
  - `playThrough(reg: Registry, seed: number, stages?: readonly StageDef[]): ThroughRun[]` — `stages` 省略時は `reg.stages`。各ステージの編成は `randomSortie(reg, stage, save.members, seed * 100 + i)`（i はステージの番号）で 1 回だけ選び、最大 `MAX_ATTEMPTS` 回の挑み直しも同じ編成。勝てなければ打ち切る（今と同じ）
  - `countReplays(reg: Registry, prev: StageDef, save: SaveData, target: number, seed: number): number` — `save` から `prev` を、毎回 `randomSortie` で選び直して遊ぶ。勝てば `applyStageClear` で経験値を入れる。負け・時間切れも 1 回と数え、セーブは変えない。仲間全員の平均レベルが `target` 以上になった回数を返す（最初から届いていれば 0）。10 回で届かなければ 11
  - `type ThroughStat = { stageId: string; reached: number; expectedLevel: number; avgLevelOnArrival: number; medianReplays: number | null; over10: number }`、`summarizeThrough(reg: Registry, runs: ThroughRun[][]): ThroughStat[]`、`formatThroughTable(stats: ThroughStat[]): string`（列: ステージ・想定Lv・到達・着いたときの平均Lv・遊び直し(中央値)・10超(回)）。通しの表には、この工程では判定を付けない（目安は工程 4 で決める）

- [ ] **Step 1: 失敗するテストを書く**

```ts
it('countReplays: 最初から届いていれば 0', () => { ... });
it('countReplays: 届かないまま 10 回なら 11', () => { /* target を maxLevel にする */ });
it('countReplays: 負けた回はセーブを変えない', () => { /* 敵が強すぎて勝てない作りの小さなステージ、または勝てない編成 */ });
it('summarizeThrough: 中央値と 10 超の数', () => { /* 手で作った ThroughRun */ });
```
`balance.slow.test.ts` の通しのテストを、`playThrough(reg, 1, reg.stages.slice(0, 2))` で書き直す（順に進む・打ち切りは最後だけ・同じシードなら同じ・ステージ 2 の `replays` が数）

- [ ] **Step 2: 失敗を確かめる** — Run: `npx vitest run src/core/balance-measure.test.ts` / Expected: FAIL
- [ ] **Step 3: 実装する**
- [ ] **Step 4: 確かめる** — Run: `npm test && npm run test:full` / Expected: PASS。`test:full` の所要時間を書き留める（今は約 25 分。短くなるはず）
- [ ] **Step 5: コミット** — `git commit -m "feat: 通しをランダムな編成にし、遊び直しで想定レベルに届く回数を測る"`

---

### Task 8: CLI と集計の道具

**Files:**
- Modify: `tools/balance.ts`
- Create: `tools/balance-report.ts`、`src/core/balance-args.ts`（引数の解釈。テストできるように純関数で）
- Modify: `package.json`（`"balance:report": "vite-node tools/balance-report.ts --"`）
- Test: `src/core/balance-args.test.ts`、`src/core/balance-measure.test.ts`

**Interfaces:**
- Produces:
  - 使い方: `npm run balance -- [--stages <id,id,...>] [--seeds <N>] [--seed-from <N>] [--no-stages] [--through] [--json <path>] [--check]`
    - 既定: 全ステージ・40 シード（1〜40）・ステージごとの測定だけ。`--through` で通しも流す。`--no-stages` でステージごとの測定を流さない（通しだけの束に使う）。`--seed-from` は束に分けるときの最初のシード
    - `--json` は生の結果 `{ version: 1, stageTrials: StageTrial[], throughRuns: ThroughRun[][] }` を書く（表も標準出力に出す）
    - `--check`: ステージの表に判定が 1 つでもあれば終了コード 1
    - 不正な引数・存在しないステージ ID は終了コード 2 と使い方
  - `parseBalanceArgs(argv: string[], stageIds: string[]): { ok: true; value: BalanceArgs } | { ok: false; error: string }`
  - `npm run balance:report -- <json>... [--check]` — JSON を全部読んで、ステージごとの試行と通しを合わせて集計し、2 つの表を出す。`--check` は上と同じ。読めない・形が違う・`version` が違うファイルがあれば、そのファイル名を出して終了コード 2
  - `mergeResults(files: { name: string; text: string }[]): { ok: true; value: { stageTrials: StageTrial[]; throughRuns: ThroughRun[][] } } | { ok: false; error: string }`（`balance-measure.ts`。ファイルの読み書きは CLI 側）

- [ ] **Step 1: 失敗するテストを書く**

```ts
it('parseBalanceArgs: 既定は全ステージ・40 シード・通しなし', () => { ... });
it('parseBalanceArgs: --stages stage3,stage7 --seeds 20 --seed-from 21 --through --json out.json --check', () => { ... });
it('parseBalanceArgs: 知らないステージ ID・0 や小数のシード数・知らないフラグはエラー', () => { ... });
it('mergeResults: 2 ファイルの試行と通しをつなぐ', () => { ... });
it('mergeResults: JSON でない・version が違う・欄が無いファイルは、その名前を含むエラー', () => { ... });
```

- [ ] **Step 2: 失敗を確かめる** — Run: `npx vitest run src/core/balance-args.test.ts src/core/balance-measure.test.ts` / Expected: FAIL
- [ ] **Step 3: 実装する**
- [ ] **Step 4: 確かめる**

Run: `npm test && npm run balance -- --stages stage1,stage2 --seeds 2 --through --json /tmp/claude-1000/b.json && npm run balance:report -- /tmp/claude-1000/b.json`
Expected: テストが PASS。2 つの表が出て、`balance` と `balance:report` のステージの表が同じ

- [ ] **Step 5: コミット** — `git commit -m "feat: バランステストの CLI にステージ・シードの指定と JSON の書き出し、集計の道具を足す"`

---

### Task 9: GitHub Actions のワークフロー（手で始めたときだけ）

**Files:**
- Create: `.github/workflows/balance.yml`

**Interfaces:**
- Consumes: Task 8 の CLI

決めたこと:
- `on: workflow_dispatch` だけ。入力: `stages`（文字列、空なら全ステージ）、`seeds`（数、既定 40）、`through`（真偽、既定 true）
- ジョブ `plan`: `assets/stages/*.json` からステージ ID の一覧を作り（`stages` の入力があればそれ）、matrix の JSON を出す
- ジョブ `stage`（matrix: ステージ ID ごと）: `npm run balance -- --stages <id> --seeds <seeds> --json stage-<id>.json`、成果物として上げる
- ジョブ `through`（`through` が true のときだけ。matrix: シードを 4 束に分ける。束 k は `--seed-from` で始まり `--seeds` で数を指定）: `npm run balance -- --no-stages --through --seed-from <n> --seeds <m> --json through-<k>.json`
- ジョブ `report`（`stage`・`through` の後。`if: always()` にはしない。どれかが落ちたら集計しない）: 成果物を全部取り、`npm run balance:report -- *.json --check` の表を `$GITHUB_STEP_SUMMARY` に書く。帯の外があればこのジョブが失敗する（表は失敗しても summary に残す）
- `permissions: contents: read`。`actions/checkout`・`actions/setup-node` は `deploy.yml` と同じ SHA。`actions/upload-artifact`・`actions/download-artifact` は v4 系の最新リリースのコミット SHA を調べて固定する
- Node 22・`npm ci`・`cache: npm`

- [ ] **Step 1: ワークフローを書く**
- [ ] **Step 2: 構文を確かめる** — Run: `npx --yes @action-validator/cli .github/workflows/balance.yml`（使えなければ `python3 -c "import yaml,sys; yaml.safe_load(open(sys.argv[1]))" .github/workflows/balance.yml`）/ Expected: エラーなし
- [ ] **Step 3: コミット** — `git commit -m "ci: バランステストを手で始めたときだけ並べて流すワークフローを足す"`
- 実際に動かすのは、push と依頼者の確認の後（この計画の範囲外。push・PR は依頼者の指示があったときだけ）

---

### Task 10: 正典を今の動きに直す

**Files:**
- Modify: `README.md`（「難易度を測る」の節、開発コマンド、`parTimes` の決め方の文（「通しのクリア(秒)」→「ステージごとの測定のクリア(秒)」）、ファイルの一覧の表に `balance-party.ts`・`balance-measure.ts`・`balance-args.ts`・`balance-report.ts`・`balance.yml`、ステージの欄に `expectedLevel`）
- Modify: `CLAUDE.md`（開発コマンドの `npm run balance` の説明と所要時間、`npm run balance:report`、GitHub Actions で手で始める方法）
- Modify: `HANDOVER.md`（`## 進捗`: 工程 1 を完了、段階・次にやること）

- [ ] **Step 1: 書き直す**。消した物（突っ込み・急ぎ・育てた場合・見張りの壁の説明のうち測定に関わる部分）を正典から消す。帯の数字は仮であることを書く
- [ ] **Step 2: 確かめる** — Run: `npm test && npm run build` / Expected: PASS
- [ ] **Step 3: コミット** — `git commit -m "docs: バランステストの作り直しを README と CLAUDE.md に反映する"`
