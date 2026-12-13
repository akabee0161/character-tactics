# 戦闘のテンポの作り直し 工程 1（仕組み）実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** HP の物差しを倍率 1 に戻し、勝ちの条件 3 種類（着く・守り切る・殲滅）と、警告つきの波（`waves`）を入れ、ステージ 1〜3 を仮の形にして測る。

**Architecture:** 波は `assets/stages/*.json` の `waves`（今の `spawners` を置き換え）で、`src/core/spawns.ts` が出す時刻と場所を決め、`sim.ts` が出す。勝ちの条件は `VictoryCond` を 3 種の判別共用体にし、`objectives.ts` が判定、`balance.ts` のボットが種類ごとに動く。表示は純関数（文言・残り・警告の一覧）をテストし、描画は Artifact の見本で依頼者と合わせてから書く。

**Tech Stack:** TypeScript、Vitest、Canvas2D、`npm run balance`（ボット）

**Spec:** `docs/superpowers/specs/2026-12-13-combat-tempo-design.md`

## Global Constraints

- 返答・コミット・文書は日本語。コミットは Conventional Commits + 日本語の要約。git の user.name が `akabee0161` であることを最初に確かめる
- テストを先に書く（TDD）。描画コード（Canvas2D）にはユニットテストを書かず、CDP のスクリーンショットで確かめる（README「描画と入力をブラウザで確認する」）
- ゲーム内の表示文字列は漢字仮名交じり（常用漢字中心、ルビなし）。低学年でも読める語
- ダメージの式（`computeDamage`）・地形・負けの条件（ロランが倒れたら負け）は変えない。ボットに退く・入れ替える動きを足さない
- 波は決まった場所・決まった時刻（ランダムにしない）
- `docs/superpowers/` の既存の文書は直さない。最新の状態は README.md と CLAUDE.md に書く
- `npm run balance` は背景で、長い timeout（600000 ms 以上）で流す
- push・PR・マージは依頼者の指示があったときだけ
- 最後に `npm test` と `npm run build` が通ること

## Review Focus

1. 波が出る場所の上に味方が立っている → 敵は近くの空いた歩けるマスに出て、味方と重ならない（Task 2 のテスト）
2. 同じ秒に出る波が 2 つある・`at` が前の波より小さい JSON → 読み込みでエラー（Task 1 のテスト）
3. `annihilate` で、敵が 0 体でもまだ出ていない波があるときは勝ちにならない（Task 3 のテスト）
4. `survive` の秒が `BATTLE_TIME_LIMIT`（900）以上 → ボットが必ず時間切れになるので、テストで弾く（Task 3 のテスト）
5. ロランが倒れた tick と `survive` の秒に達した tick が同じ → 負け（今の「負けを先に見る」を保つ。Task 3 のテスト）

---

### Task 1: 波（`waves`）で `spawners` を置き換える

**Files:**
- Modify: `src/engine/schema.ts`（`SpawnerDef`・`readSpawners` を `WaveDef`・`readWaves` に。`StageDef.spawners` → `waves`）
- Modify: `src/core/spawns.ts`（`dueSpawns` → `dueWaves`）、`src/core/sim.ts`（`runSpawns`）、`src/core/state.ts`・`src/core/types.ts`（`spawnCounts` → `wavesSpawned`）
- Modify: `src/core/balance.ts`（`spawnsLeft`・`outcomeOf` の湧き残り）、`src/ui/stat-card.ts`（`stageEnemies`）、`src/engine/stage-limits.test.ts`
- Modify: `assets/stages/stage2.json`・`stage5.json`・`stage7.json`・`stage9.json`・`stage10.json`
- Test: `src/engine/schema.test.ts`、`src/core/spawns.test.ts`、`src/core/sim.test.ts`、`src/ui/stat-card.test.ts`、`spawners` を使う既存のテスト（`grep -rln spawners src`）

**Interfaces:**
- Produces:
  - `export type WaveEnemy = { defId: string; pos: Vec2 }`
  - `export type WaveDef = { at: number; enemies: WaveEnemy[] }`（`at` は戦闘開始からの秒）
  - `StageDef.waves: WaveDef[]`（`at` の昇順。省略時は `[]`）
  - `BattleState.wavesSpawned: number`（出し終えた波の数。`waves` の先頭から数える）
  - `export function dueWaves(waves: WaveDef[], spawned: number, time: number): number[]`（いま出す波の添字。`spawned` 以降で `at <= time` のもの、昇順）
  - `export function wavesLeft(state: BattleState): number`（まだ出ていない波の敵の数の合計。`spawns.ts`）

- [ ] **Step 1: 今の湧き口のステージの基準を取る**（データを書き換える前に）

Run: `npm run balance -- --stages stage2,stage5,stage7,stage9,stage10 --seeds 5 > /tmp/claude-1000/waves-before.txt`（背景で）
Expected: 表が出る。Step 9 でこれと比べる。

- [ ] **Step 2: 失敗するテストを書く**

`schema.test.ts`:
- `waves` を読む: `{ at: 20, enemies: [{ defId: 'narazumono', pos }] }` が `stage.waves` に入る
- `at` が前の波以下（同じ秒を含む）ならエラー（パスは `waves[1].at`）
- `enemies` が空ならエラー
- 波の敵の `pos` が歩けないマスならエラー。配置の線（`placement.minY`）より下でもエラーにしない
- `spawners` が書かれていたらエラー（文言「waves に 書きかえる」）

`spawns.test.ts`:
- `dueWaves([{at:5},{at:10}], 0, 4.99)` → `[]`、`(…, 0, 5)` → `[0]`、`(…, 0, 12)` → `[0, 1]`、`(…, 1, 12)` → `[1]`、`(…, 2, 99)` → `[]`

`sim.test.ts`:
- 2 体の波が `at` の秒に `aggressive`・ステージの `enemyLevel` で出て、`enemySpawned` が 2 つ出る。`wavesSpawned` が 1 になる

`stat-card.test.ts`:
- `stageEnemies` が波の敵を数に入れる（`spawners` の `total` を数えていたテストを置き換える）

`stage-limits.test.ts`:
- 「enemies と spawners の total の合計が 16 体以下」を、「最初からいる敵（`enemies`）は 16 体以下」と「1 つの波の敵は 8 体以下」に置き換える（設計「同時に生きている敵は 16 体まで」の目安。合計は波を倒しながら進むので見ない）

- [ ] **Step 3: テストを流して落ちることを確かめる**

Run: `npx vitest run src/engine/schema.test.ts src/core/spawns.test.ts src/core/sim.test.ts src/ui/stat-card.test.ts src/engine/stage-limits.test.ts`
Expected: FAIL（`waves`・`dueWaves` が無い）

- [ ] **Step 4: `schema.ts` に `WaveDef`・`readWaves` を書く**

`readWaves(ctx, v, checkWalkable)`。`checkAboveLine` は渡さない。`SpawnerDef`・`readSpawners` は消す。

- [ ] **Step 5: `spawns.ts`・`sim.ts`・`state.ts`・`types.ts` を直す**

`runSpawns` は `dueWaves` の各波の敵を `makeEnemyUnit(…, { kind: 'aggressive' }, stage.enemyLevel)` で出し、`wavesSpawned` を進める。`balance.ts` の `spawnsLeft` は `state.wavesSpawned < state.stage.waves.length`、`outcomeOf` の湧き残りは `wavesLeft(state)`。`stat-card.ts` は波の敵を 1 体ずつ数える。

- [ ] **Step 6: 5 ステージのデータを書き換える**

湧き口 1 本を、`firstAfter + every × k`（k = 0〜total−1）の秒の 1 体の波に展開する。同じ秒の敵は 1 つの波にまとめ、`at` の昇順に並べる（stage9 は 2 本が混ざる）。例: stage5 は `at` 25・43・61 の 3 波（各 ならず者 1 体、(240, 80)）。

- [ ] **Step 7: テストが通ることを確かめる**

Run: `npm test`
Expected: PASS（`spawners` を使っていた既存のテストも `waves` に直して通す）

- [ ] **Step 8: 書き換えた後の表を取る**

Run: `npm run balance -- --stages stage2,stage5,stage7,stage9,stage10 --seeds 5 > /tmp/claude-1000/waves-after.txt`（背景で）

- [ ] **Step 9: 前後の表が同じことを確かめる**

Run: `diff /tmp/claude-1000/waves-before.txt /tmp/claude-1000/waves-after.txt`
Expected: 差なし（違えば、展開の誤りを直す）

- [ ] **Step 10: コミット**

`refactor: 時間湧き（spawners）を波（waves）に置き換える`

---

### Task 2: 波の出る場所に味方がいたら、近くの空いたマスにずらす

**Files:**
- Modify: `src/core/spawns.ts`、`src/core/sim.ts`
- Test: `src/core/spawns.test.ts`

**Interfaces:**
- Consumes: Task 1 の `runSpawns`
- Produces: `export function spawnPos(state: BattleState, pos: Vec2): Vec2`

- [ ] **Step 1: 失敗するテストを書く**

- 生きているユニットが `pos` から `SPAWN_CLEAR_DIST`（24。`MELEE_RANGE` と同じ値の定数を `constants.ts` に）以内にいなければ、`pos` をそのまま返す
- 味方が `pos` に立っていれば、歩けるマスの中心のうち、どのユニットからも 24 より離れていて、`pos` から最も近いものを返す（歩けないマスは返さない）
- 同じ波で先に出た敵も「ユニット」に数える（同じ場所の 2 体目は 1 体目と重ならない）
- 倒れた（`retired`）ユニットは数えない

- [ ] **Step 2: 落ちることを確かめる**

Run: `npx vitest run src/core/spawns.test.ts`
Expected: FAIL

- [ ] **Step 3: `spawnPos` を書き、`runSpawns` で使う**

マスの探し方は、`pos` のマスから広げる幅優先（`cellIndexAt`・`cellCenter`・`isWalkableAt`）。見つからなければ `pos`。

- [ ] **Step 4: 通ることを確かめる**

Run: `npx vitest run src/core/spawns.test.ts src/core/sim.test.ts`
Expected: PASS

- [ ] **Step 5: コミット**

`feat: 波の出る場所に味方がいるときは近くの空いたマスに出す`

---

### Task 3: 勝ちの条件 3 種類（判定とボット）

**Files:**
- Modify: `src/engine/schema.ts`（`VictoryCond`・`readVictory`）、`src/core/objectives.ts`
- Modify: `src/core/balance.ts`（`botCommands`・`goalSafeDest`・`walkableSafeDest`・`routeAvoidingGoal` の呼び出し）、`src/core/balance-party.ts`（`victory.by`）
- Modify: `src/render/draw.ts`（`drawVictoryMarker` は `reach` のときだけ）、ほか `stage.victory.pos`・`.radius`・`.by` を読む所（`grep -rn "victory\.\(pos\|radius\|by\)" src`）
- Test: `src/engine/schema.test.ts`、`src/core/objectives.test.ts`、`src/core/balance.test.ts`、`src/engine/stage-limits.test.ts`

**Interfaces:**
- Consumes: Task 1 の `wavesSpawned`・`StageDef.waves`
- Produces:
  ```ts
  export type VictoryCond =
    | { type: 'reach'; pos: Vec2; radius: number; by: 'any' | string }
    | { type: 'survive'; seconds: number }
    | { type: 'annihilate' };
  ```

- [ ] **Step 1: 失敗するテストを書く**

`schema.test.ts`:
- `{ type: 'survive', seconds: 240 }`・`{ type: 'annihilate' }` を読む。`survive` の `seconds` が無い・1 未満ならエラー

`objectives.test.ts`:
- `survive`: `time` 239.99 で戦闘中、240 で `victory`
- `survive`: ロランが倒れた tick に 240 に達したら `defeat`
- `annihilate`: 生きている敵が 0 体で、まだ出ていない波があれば戦闘中。波も出し終えて 0 体なら `victory`
- `annihilate`: 説得の相手（敵の側で生きている）が残っていれば戦闘中

`stage-limits.test.ts`:
- `survive` の `seconds` は `BATTLE_TIME_LIMIT` より小さい

`balance.test.ts`（倍率 1 の登録簿で。今のテストと同じ作り）:
- `survive` のステージで、敵が 0 体のとき、ボットは `move` を出さない（ゴールへ向かわない）
- `annihilate` のステージで、ボットは最寄りの敵へ `move` する
- `reach` のステージの今のテストは、そのまま通る

- [ ] **Step 2: 落ちることを確かめる**

Run: `npx vitest run src/engine/schema.test.ts src/core/objectives.test.ts src/core/balance.test.ts src/engine/stage-limits.test.ts`
Expected: FAIL

- [ ] **Step 3: `VictoryCond`・`readVictory`・`isVictorious` を書く**

`isVictorious` は `switch (cond.type)`。`annihilate` の「生きている敵」は `side === 'enemy' && !retired && hp > 0`。

- [ ] **Step 4: ボットを直す**

`targetFor` で目標が無いとき: `reach` は今のまま（湧き残りがなければゴール）、`survive`・`annihilate` は `null`（留まる）。ゴールの円を避ける処理（`walkableSafeDest`・`routeAvoidingGoal`・必殺技の円の判定・`nearGoal`）は `reach` のときだけ通す。`balance-party.ts` は `victory.type === 'reach' && victory.by !== 'any'` のときだけ必ず入れる。冒頭のコメントのボットの説明に 2 種類を足す。

- [ ] **Step 5: 通ることを確かめる**

Run: `npm test`
Expected: PASS

- [ ] **Step 6: コミット**

`feat: 勝ちの条件に守り切る（survive）と殲滅（annihilate）を足す`

---

### Task 4: HP の物差しを倍率 1 に戻す

**Files:**
- Modify: `assets/growth.json`（`hpScale` 1）、`assets/skills.json`（基本量を `BASE_AT_HP_SCALE_1` の値に: おまじない 7・手当て 3・駆け抜ける 2・火の雨 3・突き 4・たたき割り 6・急降下 3）、`src/ui/stat-card.ts`（`BAR_MAX.maxHp` 120）
- Modify: `README.md`（「難易度を測る」の冒頭の注意書き）
- Test: `src/core/hp-scale.test.ts`（変えずに通る）、`src/ui/stat-card.test.ts`、実アセットの数字に頼るテスト

- [ ] **Step 1: 値を変える前に、`hp-scale.test.ts` が倍率 1 でも意味を持つことを確かめる**

`hpScale` 1 では `round(base × 1) = base` を見るだけになる。テストは変えない（後で倍率を動かすときの守り）。

- [ ] **Step 2: 値を変え、`npm test` を流す**

Run: `npm test`
Expected: 実アセットの最大 HP・技の量の数字に頼るテストが落ちれば、倍率 1 の数字に直して通す（意図は変えない）。工程 2 の結果 §6 で倍率に合わせて直したテストが対象。

- [ ] **Step 3: README を直す**

「難易度を測る」の冒頭: 戦闘のテンポの作り直し（`2026-12-13-combat-tempo-design.md`）の工程 1 で `hpScale` を 1 に戻したこと、ステージ 4〜10 は工程 3 まで 1 戦が短く帯の外で、`--check` と Actions の `balance` は失敗のままであることに書き換える。`hpScale` を変えたときの決まり（技の基本量・`BAR_MAX.maxHp`）は残す。

- [ ] **Step 4: コミット**

`fix: HP の倍率（hpScale）を 1 に戻し、技の基本量も倍率 1 の値にする`

---

### Task 5: 測定に「ピンチ（平均）」の列を足す

**Files:**
- Modify: `src/core/balance.ts`（`BattleOutcome` に `pinched`）、`src/core/balance-measure.ts`（`StageTrial.pinched`・`StageStat.avgPinched`・`formatStageTable`・`RawResults.version` 3・`RESULTS_VERSION`）
- Modify: `README.md`（表の列・`--json` の版）
- Test: `src/core/balance-measure.test.ts`、`src/core/balance.test.ts`

**Interfaces:**
- Produces: `BattleOutcome.pinched: number`（戦闘の終わりに `side === 'player' && pinchShown` の数）、`StageTrial.pinched: number`、`StageStat.avgPinched: number`（勝った回の平均。`avgFallen` と同じ母数）

- [ ] **Step 1: 失敗するテストを書く**

- `summarizeStage`: 勝った回の `pinched` が 2 と 0、負けた回が 5 → `avgPinched` 1
- `formatStageTable`: 見出しの「倒れた(平均)」の後に「ピンチ(平均)」があり、値は小数 1 桁
- `version` が 2 の JSON を `balance:report` の読み込みが弾く（3 だけを受ける）
- `runBattle` の `pinched` が、`pinchShown` の立った味方の数と同じ

- [ ] **Step 2: 落ちることを確かめる**

Run: `npx vitest run src/core/balance-measure.test.ts src/core/balance.test.ts`
Expected: FAIL

- [ ] **Step 3: 実装する**

帯（`stageVerdict`）には入れない（設計: 帯にするかは数字を見て依頼者と決める）。

- [ ] **Step 4: 通ることを確かめ、README の表の列と `version` 3 を直す**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: コミット**

`feat: バランスの表にピンチになった仲間の平均を足す`

---

### Task 6: 勝ちの条件・残り・警告の中身（純関数）と、守り切るの評価を出さない

**Files:**
- Create: `src/ui/objective-text.ts`、`src/ui/objective-text.test.ts`
- Modify: `src/core/constants.ts`（`WAVE_WARN_SECONDS = 3`）、`src/core/spawns.ts`
- Modify: `src/ui/clear-time.ts`（`hasTimeRank`）、`src/ui/screens.ts`（ステージの一覧・結果の画面）
- Test: `src/core/spawns.test.ts`、`src/ui/clear-time.test.ts`

**Interfaces:**
- Produces:
  - `export function victoryLabel(cond: VictoryCond): string` → `reach`: `'ゴールに 着けば 勝ち'`、`survive`: `` `${formatClearTime(seconds)} 守り切れば 勝ち` ``、`annihilate`: `'敵を 全部 倒せば 勝ち'`（文言は Task 7 の見本で直してよい）
  - `export function victoryProgress(state: BattleState): string | null` → `survive`: `` `残り ${formatClearTime(max(0, seconds − time))}` ``、`annihilate`: `` `残りの 敵 ${生きている敵 + wavesLeft}` ``、`reach`: `null`
  - `export type WaveWarning = { pos: Vec2; secondsLeft: number }`
  - `export function upcomingWarnings(stage: StageDef, spawned: number, time: number, warn = WAVE_WARN_SECONDS): WaveWarning[]`（`spawns.ts`。まだ出ていない波で `at − warn <= time < at` のものの、全部の敵の場所）
  - `export function hasTimeRank(cond: VictoryCond): boolean`（`survive` だけ false）

- [ ] **Step 1: 失敗するテストを書く**

- `victoryLabel`: 3 種類の文字列（`survive` 240 → `'4分0秒 守り切れば 勝ち'`）
- `victoryProgress`: `survive` 240 で `time` 100.4 → `'残り 2分19秒'`。`time` 250 → `'残り 0秒'`。`annihilate` で敵 2 体・出ていない波の敵 3 体 → `'残りの 敵 5'`。`reach` → `null`
- `upcomingWarnings`: `at` 20 の波（2 体）で `time` 16.9 → `[]`、17 → 2 件（`secondsLeft` 3）、19.5 → 2 件（0.5）、`spawned` 1（出た後）→ `[]`
- `hasTimeRank`: `survive` → false、`reach`・`annihilate` → true

- [ ] **Step 2: 落ちることを確かめる**

Run: `npx vitest run src/ui/objective-text.test.ts src/core/spawns.test.ts src/ui/clear-time.test.ts`
Expected: FAIL

- [ ] **Step 3: 実装し、`screens.ts` で `hasTimeRank` が false のステージは評価と時間を出さない**

ステージの一覧（`bestTimes` の行）と、結果の画面の `drawClearTime` の両方。セーブの `bestTimes` は今までどおり書く（設計: 消さずに使わない）。

- [ ] **Step 4: 通ることを確かめる**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: コミット**

`feat: 勝ちの条件の文言・残り・波の警告の中身を足し、守り切るでは評価を出さない`

---

### Task 7: 勝ちの条件と警告の表示（見本で合わせてから描く）

**Files:**
- Modify: `src/render/draw.ts`（上の帯 `drawTopBar`・警告の印）、必要なら `src/main.ts`（戦闘の始まりの表示）

**Interfaces:**
- Consumes: Task 6 の `victoryLabel`・`victoryProgress`・`upcomingWarnings`

- [ ] **Step 1: 見本を Artifact で見せる**

論理 540×945 の画面の見本（HTML）を、状態ごとに並べて公開する: ①戦闘の始まり（勝ちの条件を出す）②`survive` の戦闘中（上の帯に残り時間）③`annihilate` の戦闘中（残りの敵）④警告（左・右・下に出る場所の印と残り秒）⑤`reach`（今のまま）。依頼者の決まり: UI の細部は文字で並べず、状態ごとの見本で合わせる。

- [ ] **Step 2: 依頼者の承認を待つ**（ここで止まる。直しの指示があれば見本を直して再度見せる）

- [ ] **Step 3: 承認された見本どおりに描く**

- [ ] **Step 4: CDP で確かめる**

README「描画と入力をブラウザで確認する」の手順で、stage2（Task 8 の後なら `survive`）の戦闘中と、警告の出ている瞬間を撮り、見本と並べて Artifact で見せる。

- [ ] **Step 5: `npm test` と `npm run build` を流してコミット**

`feat: 勝ちの条件・残り・波の警告を画面に出す`

---

### Task 8: ステージ 1〜3 を仮の形にして測る

**Files:**
- Modify: `assets/stages/stage1.json`・`stage2.json`・`stage3.json`
- Create: `docs/superpowers/specs/2026-12-13-combat-tempo-step1-results.md`
- Modify: `README.md`（ステージの JSON の説明に `waves`・`victory` の 3 種類、調整で動かしてよいものに設計の追加分）、`HANDOVER.md`（進捗）

仮の値（設計 6 節。出る場所が歩けないマスで読み込みが落ちたら、同じ向きの一番近い歩けるマスにずらす）:

| ステージ | 勝ちの条件 | 波（秒: 敵 × 数 @ 場所） |
|---|---|---|
| stage1 | `reach`（今のまま） | 15: ならず者 × 2 @ 左 (48, 336) |
| stage2 | `survive` 240 秒 | 20: ならず者 × 2 @ 上 (240, 80) / 50: ならず者 × 2 @ 左 (48, 304) / 80: ならず者 × 2 @ 右 (464, 304) / 110: ならず者 × 2 @ 左下 (48, 688) / 140: ならず者 × 2 @ 上 (240, 80) と 弓兵 × 1 @ 右 (464, 304) / 170: ならず者 × 2 @ 右下 (432, 688) と × 1 @ 左 (48, 304) / 200: 盾持ち × 1 @ 上 (240, 80) と ならず者 × 2 @ 下 (240, 688) |
| stage3 | `annihilate` | 30: ならず者 × 2 @ 左下 (48, 560) / 60: ならず者 × 2 @ 右下 (464, 560) / 90: 弓兵 × 2 @ 上 (240, 80) / 120: ならず者 × 2 @ 下 (240, 688) |

stage2 の今の波（20 秒の ならず者 1 体、(400, 80)）は上の表に置き換える。敵の ID は、ならず者 `narazumono`・弓兵 `yumihei`・盾持ち `tatemochi`。最初からいる敵・`enemyLevel`・想定レベルは変えない。

- [ ] **Step 1: データを書き、`npm test` を流す**

Run: `npm test`
Expected: PASS（`stage-limits.test.ts` の 1 つの波 8 体以下・`survive` の秒の上限を含む）

- [ ] **Step 2: 測る**

Run: `npm run balance -- --stages stage1,stage2,stage3 --seeds 40`（背景で）

- [ ] **Step 3: 結果の文書を書く**

表（勝率・想定−2・クリア(秒)・時間切れ・倒れた・ピンチ）と、仮の値・読み取ったこと（力押しで勝てているか＝ピンチと倒れたが 0 に近いか、`survive` で負けているか）。値の調整はしない（工程 2 で依頼者が遊んでから）。

- [ ] **Step 4: README・HANDOVER の進捗を直す**

進捗は「1. 仕組み（完了）」「2. ステージ 1〜3 の調整 ← 今ここ」、次にやること「依頼者が develop のプレビューでステージ 1〜3 を遊ぶ」など。

- [ ] **Step 5: `npm test` と `npm run build` を流す**

Expected: 両方とも通る

- [ ] **Step 6: コミット**

`feat: ステージ 1〜3 を仮の勝ちの条件と波にし、測った結果を足す`
