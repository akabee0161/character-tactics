# 戦闘のテンポの作り直し 工程 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ステージ 4〜10 を、ステージ 2・3 と同じ形（敵が切れ目なく出る・勝ちの条件が交互・後半ほど強いが子供が遊べる）に作り、ステージ 2・3 を今より簡単にして、全ステージで `npm run balance -- --check` を通す。

**Architecture:** 測定の帯を「ステージごとの傾きの表」にする純ロジックの変更（Task 1）と、敵 1 体を倒すのに要る攻撃回数を出す道具（Task 2）を先に作る。その後はステージの JSON（`assets/stages/stage*.json`）の値を「仮の値 → 40 シードの測定 → 直す」で決める（Task 3〜6）。

**Tech Stack:** TypeScript、Vitest、vite-node。ステージとユニットの定義は `assets/` の JSON。

**Spec:** `docs/superpowers/specs/2026-12-13-combat-tempo-step3-design.md`（全体の設計は `2026-12-13-combat-tempo-design.md`、工程 2 の結果は `2026-12-13-combat-tempo-step2-results.md`）

## Global Constraints

- 想定レベル（`expectedLevel`）は今の値のまま（1・5・7・9・11・12・13・15・16・18）。経験値・`xpRate`・`xpPerLevel` は触らない（工程 4）
- 敵 1 体を倒すのに通常の攻撃で 2〜4 回（5 回以上は失敗）
- 最初からいる敵は 16 体以下、1 つの波は 8 体以下、同時に生きている敵は 16 体まで（目安）、どの波も `WAVE_WARN_SECONDS` 以上の秒に出る（テストが見る）
- `enemyLevel` は遊ぶ順に下がらない（テストが見る）。勝ちの条件: ステージ 4 着く・5 守り切る・6 着く・7 殲滅・8 守り切る・9 殲滅・10 着く。`survive` の秒は `BATTLE_TIME_LIMIT`（900）より小さい
- 地形・説得・村・加入の会話は動かさない。ステージ 1 は動かさない
- 帯: 勝率 80〜100%、時間切れ 0〜5%、ピンチ 1.5〜4、敵なしの割合 0〜5%、最長の敵なし 0〜10 秒。倒れた・想定−2 はステージごとの目安の ±0.5 人・±10 ポイント（Task 1 の表）
- 測定は `npm run balance -- --stages <id,...> --seeds 40`。長いのでバックグラウンドで `timeout 600000` 以上。コミットは Conventional Commits + 日本語の要約。push・PR・マージは依頼者が言ったときだけ（PR は develop 宛、5 項目のテンプレート）。返答は日本語。完了前に `npm test` と `npm run build`
- `docs/superpowers/` 配下は作成時点のログ（遡って直さない）。最新の状態は README.md と CLAUDE.md に反映する

## Review Focus

- 守り切る（ステージ 8）に説得の相手がいる: 説得の相手を倒すか加えるまで敵に数える。ボットの編成に説得役が入る → Task 5 で `--stages stage8` の勝率・時間切れ 0 を確かめる
- 波を足した後も、村（ステージ 4・7・9）へボットが寄って加入できる → Task 3・5 で測定の「出撃(平均)」が加入後の人数と合う
- 敵が射程のわずか外で止まる膠着（工程 2 で直した `stepTo`）が再発しない → 各ステージで時間切れ 0%
- ステージ 2・3 を簡単にしたときに敵なしが 5% を超える（ダレが戻る）→ Task 6 で敵なし ≤ 5% を確かめる
- ステージ 1 を帯の対象から外した結果、勝率・時間切れだけは見る → Task 1 のテスト

---

### Task 1: 測定の帯をステージごとの傾きにする

**Files:**
- Modify: `src/core/balance-measure.ts`（帯の定義・`stageVerdict`）
- Test: `src/core/balance-measure.test.ts`
- Modify: `README.md`（「難易度を測る」の帯の説明）

**Interfaces:**
- Produces: `STAGE_TARGETS: Readonly<Record<string, { fallen: number; below: number }>>`、`fallenBandOf(stageId: string): [number, number]`、`belowBandOf(stageId: string): [number, number]`、`TUTORIAL_STAGE_IDS: readonly string[]`（`['stage1']`）。`stageVerdict(s: StageStat)` はこれらを使う。既存の `FALLEN_BAND`・`BELOW_BAND`（表に無いステージの既定）は残す。`SECONDS_BAND` を `[90, 300]` にする

`STAGE_TARGETS` の値（倒れた / 想定−2 の勝率）: stage2 0.8 / 70、stage3 0.95 / 67、stage4 1.1 / 64、stage5 1.25 / 61、stage6 1.4 / 58、stage7 1.55 / 54、stage8 1.7 / 51、stage9 1.85 / 48、stage10 2.0 / 45。帯は倒れた `[max(0, 目安 − 0.5), 目安 + 0.5]`、想定−2 `[目安 − 10, 目安 + 10]`。

- [ ] **Step 1: 失敗するテストを書く** — `src/core/balance-measure.test.ts` に次を足す（`FALLEN_BAND`・`BELOW_BAND` を使う既存のテストのうち stageId が `'stage2'` のものは、表のある stage2 の帯（`fallenBandOf('stage2')` など）に直す）
  - `'ステージごとの目安は、倒れたが増え、想定−2 が減る（stage2 → stage10）'`: `STAGE_TARGETS` の stage2〜stage10 を順に見て、`fallen` が単調増加・`below` が単調減少。stage2 は `{ fallen: 0.8, below: 70 }`、stage10 は `{ fallen: 2.0, below: 45 }`
  - `'帯は目安の ±0.5 人・±10 ポイント'`: `fallenBandOf('stage2')` が `[0.3, 1.3]`（`toBeCloseTo` で比べる）、`fallenBandOf('stage10')` が `[1.5, 2.5]`、`belowBandOf('stage2')` が `[60, 80]`、`belowBandOf('stage10')` が `[35, 55]`。表に無いステージ（`'x'`）は `FALLEN_BAND`・`BELOW_BAND`
  - `'stageVerdict はそのステージの帯で判定する'`: `{ ...OK, stageId: 'stage10', avgFallen: 2.4 }` は帯の中（`[]`）、`{ ...OK, stageId: 'stage2', avgFallen: 1.4 }` は `['倒れた']`
  - `'チュートリアル（stage1）は勝率と時間切れだけ見る'`: `{ ...OK, stageId: 'stage1', avgFallen: 0, avgPinched: 0, avgEmptyShare: 40, avgLongestEmpty: 9, medianSeconds: 24, belowRate: null }` は `[]`、`winRate: 50` にすると `['勝率']`、`timeoutRate: 10` にすると `['時間切れ']`
- [ ] **Step 2: 失敗を確かめる** — `npx vitest run src/core/balance-measure.test.ts` が、未定義の名前で落ちる
- [ ] **Step 3: 実装** — `STAGE_TARGETS`・`fallenBandOf`・`belowBandOf`・`TUTORIAL_STAGE_IDS` を `balance-measure.ts` に足し、`stageVerdict` を、チュートリアルなら勝率・時間切れだけ、それ以外はステージごとの帯で判定する形にする。`SECONDS_BAND` のコメントに「ステージ 3（殲滅・約 108 秒。依頼者が『いい感じ』）が入るよう下端を 90 にした」と書く
- [ ] **Step 4: 通ることを確かめる** — `npx vitest run src/core/balance-measure.test.ts` と `npm test`
- [ ] **Step 5: README** — 「難易度を測る」の帯の説明を、ステージごとの傾き（上の表）・チュートリアルの扱い・クリア(秒) 90〜300 に直す
- [ ] **Step 6: Commit** — `git add src/core/balance-measure.ts src/core/balance-measure.test.ts README.md && git commit -m "feat: 測定の帯を、倒れた・想定−2 のステージごとの傾きにする"`

### Task 2: 敵を倒すのに要る攻撃回数を出す道具

**Files:**
- Create: `src/core/balance-hits.ts`、`src/core/balance-hits.test.ts`、`tools/hits.ts`
- Modify: `package.json`（`"hits": "vite-node tools/hits.ts --"`）、`README.md`（開発コマンドの一覧）

**Interfaces:**
- Produces: `hitsToKill(attacker: Unit, victim: Unit): number`（`Math.ceil(victim.hp / dmg)`、`dmg` は `computeDamage`（`src/core/combat.ts`）に `power: attacker.power`・`guard`・`resist`・`bowDamageCap` は `victim` の値、`ignoresGuard`・`attackKind` は `attacker` の値（`attackKind: attacker.attack`）、`bondBonus: 0`・`neraiuchi: false`・`targetFunbaru: false` を渡して得る）。CLI: `npm run hits -- <stageId>` は、そのステージの敵（最初の敵と波）の `defId` ごとに、想定レベルの仲間（`createBattleState(reg, stage, expectedSave(reg, stage, stage.expectedLevel, 1), 1)` の味方で `attack` が `melee` か `bow` のもの）の通常の攻撃で倒す回数の最小・最大を 1 行ずつ出す。敵は `makeEnemyUnit(reg, 'x', defId, pos, ai, stage.enemyLevel)`（`src/core/state.ts`）で作る

- [ ] **Step 1: 失敗するテストを書く** — `balance-hits.test.ts`: `'hitsToKill は HP ÷ ダメージ（computeDamage）を切り上げる'`。`testRegistry()`（`src/core/testing.ts`）から味方 1 体と敵 1 体の `Unit` を作り、`attacker.power = 10`・`victim.guard = 2`・`victim.hp = 20`（`attack: 'melee'`）で `hitsToKill` が 3（ダメージ 8 → 20/8 = 2.5 → 3）。`victim.hp = 8` で 1。`guard` が `power` 以上でもダメージは 1 なので `victim.hp = 5`・`guard = 20` で 5
- [ ] **Step 2: 失敗を確かめる** — `npx vitest run src/core/balance-hits.test.ts` が落ちる
- [ ] **Step 3: 実装** — `hitsToKill` を `balance-hits.ts` に、CLI を `tools/hits.ts` に書く（読み込みの失敗は `tools/balance.ts` と同じ作りで終了コード 2）
- [ ] **Step 4: 確かめる** — `npx vitest run src/core/balance-hits.test.ts`、`npm run hits -- stage3` が敵ごとの回数を出す
- [ ] **Step 5: Commit** — `git commit -m "feat: 敵を倒すのに要る攻撃回数を出す道具（npm run hits）を足す"`

### Task 3: ステージ 4・5・6

**Files:**
- Modify: `assets/stages/stage4.json`、`stage5.json`、`stage6.json`、`README.md`（必要なら）、`docs/superpowers/ledgers/`（台帳）

ステージ 2・3 と同じ作り方（`2026-12-13-combat-tempo-step2-results.md` の「決めた値」参照）: 波は 7〜10 秒おきに、2〜3 体（弓兵・盾持ち・魔導士を混ぜる）を、上・左・右・下の場所へ順に出す。

- [ ] **Step 1: 勝ちの条件を入れる** — stage4 は `reach`（今のまま）、stage5 は `survive`（`seconds` は 180〜240）、stage6 は `reach`（ゴールを小さく）。`enemyLevel` は `npm run hits -- <stage>` で、想定レベルの仲間が敵を 2〜4 回で倒す値にする（遊ぶ順に下がらない。stage3 の値以上）
- [ ] **Step 2: 波を書く** — 各ステージの `waves` に、切れ目なく出る波を書く。ステージごとの強さは Task 1 の表（stage4 は倒れた約 1.1、stage5 は約 1.25、stage6 は約 1.4）に合わせて、密度（間隔・1 回の数）で出す。stage4・5 の村、stage6 の説得（`ally06-foe`）は動かさない
- [ ] **Step 3: 測る** — `npm run balance -- --stages stage4,stage5,stage6 --seeds 40`（バックグラウンド）。帯の外が出た項目を直す（倒れたが目安より多ければ敵のレベルか波を弱く、敵なしが 5% を超えれば波を詰める）。時間切れが 1 件でも出たら原因を調べる
- [ ] **Step 4: テスト** — `npm test`（`stage-limits`・`schema` が落ちないこと）、`npm run build`
- [ ] **Step 5: Commit** — `git commit -m "feat: ステージ 4・5・6 の勝ちの条件と波を、傾きの目安に合わせて作る"`

### Task 4: ステージ 7・8・9・10

**Files:**
- Modify: `assets/stages/stage7.json`〜`stage10.json`、`docs/superpowers/ledgers/`

- [ ] **Step 1: 勝ちの条件を入れる** — stage7 は `annihilate`（最初の敵と波を全部倒す。`parTimes` は最後の波より後。工程 2 の stage3 の決め方）、stage8 は `survive`（180〜240 秒。説得の相手あり）、stage9 は `annihilate`、stage10 は `reach`（ゴールの `radius` を小さく、前にガルムを置く。ガルムを倒せば勝ち）。`enemyLevel` は Task 3 と同じく `npm run hits` で決める
- [ ] **Step 2: 波を書く** — 目安は倒れた stage7 約 1.55・stage8 約 1.7・stage9 約 1.85・stage10 約 2.0。後半ほど、密度・同時に出る数・弓兵や魔導士の割合で強くする
- [ ] **Step 3: 測る** — `npm run balance -- --stages stage7,stage8,stage9,stage10 --seeds 40`。stage8 は説得の相手がいる守り切るなので、時間切れ 0・勝率が帯に入ることを特に見る
- [ ] **Step 4: テスト** — `npm test`、`npm run build`
- [ ] **Step 5: Commit** — `git commit -m "feat: ステージ 7〜10 の勝ちの条件と波を、傾きの目安に合わせて作る"`

### Task 5: ステージ 2・3 を簡単にする

**Files:**
- Modify: `assets/stages/stage2.json`、`stage3.json`、必要なら `assets/units/ally16.json`

- [ ] **Step 1: 測る** — 今の値を `npm run balance -- --stages stage2,stage3 --seeds 40` で測る（stage2 は倒れた 1.6 → 目安 0.8、stage3 は 2.2 → 目安 0.95）
- [ ] **Step 2: 直す** — 敵のレベル・波の密度・ニナの間隔を動かして、倒れたと想定−2 を Task 1 の帯に入れる。敵なしは 5% 以下のまま（波の間隔は詰めすぎない）
- [ ] **Step 3: 測り直す・テスト** — 同じ測定が帯に入る。`npm test`、`npm run build`
- [ ] **Step 4: Commit** — `git commit -m "feat: ステージ 2・3 を傾きの出発点に合わせて簡単にする"`

### Task 6: 全体を測り、文書を直す

**Files:**
- Create: `docs/superpowers/specs/2026-12-13-combat-tempo-step3-results.md`、`docs/superpowers/ledgers/2026-12-13-combat-tempo-step3.md`（台帳の写し）
- Modify: `README.md`、`HANDOVER.md`

- [ ] **Step 1: 全ステージを測る** — `npm run balance -- --seeds 40 --check`（バックグラウンド）。終了コード 0（帯の外なし）になるまで、ステージの値を直す
- [ ] **Step 2: 文書** — 結果の文書に、ステージごとの値・測定・敵を倒す回数（`npm run hits`）・試して採らなかった値を書く。README の「難易度を測る」の「`--check` は工程 3 まで失敗のまま」の記述を、通る状態に直し、`parTimes` の決め方（殲滅・守り切る）を書く。HANDOVER の進捗を直す（工程 3 完了・次は工程 4。依頼者の確認待ちの項目を書く）
- [ ] **Step 3: 検証** — `npm test`、`npm run build`
- [ ] **Step 4: 最終レビュー** — reviewer エージェントを最上位モデルで全体に流し、Minor も直す
- [ ] **Step 5: Commit** — `git commit -m "docs: 工程 3 の結果と、README・HANDOVER の更新"`。push・PR は依頼者が言ったときだけ
