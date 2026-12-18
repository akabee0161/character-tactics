# 戦闘のテンポ 工程 4（加入のレベル・通しの帯・守り切るの評価）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 途中で加わる仲間を想定レベルで加え、通しの帯を ±3 にし、測った結果を依頼者に見せてからニナの `xpRate`・遊び直しの数え方を決め、守り切るステージに倒れた人数の金・銀・銅を出す。

**Architecture:** 加入のレベルはステージ JSON の数字と、それを見るテスト。帯は `src/core/balance-measure.ts` の定数。守り切るの評価は `src/ui/clear-time.ts` の純関数・`src/ui/flow.ts` の `applyStageClear`・`src/save/save.ts` の新しい記録 `bestFallen`・`src/ui/screens.ts` の描画。

**Tech Stack:** TypeScript、Vitest、Canvas2D、vite-node（`npm run balance`）

**Spec:** `docs/superpowers/specs/2026-12-14-combat-tempo-step4-design.md`

## Global Constraints

- 想定レベル（1・5・7・9・11・12・13・15・16・18）と `xpPerLevel`（8）は変えない
- 波・敵のレベル・最初の敵は、Task 3 の報告で依頼者が決めるまで変えない
- `npm run balance` は同時に 2 本以上流さない（ENOSPC）。バックグラウンドで、timeout は 600000 以上
- 測定は 40 シード。ステージの帯から外れたら 80 シードでも
- コミットは Conventional Commits + 日本語の要約。push・PR は依頼者が言ったときだけ
- 描画コードにユニットテストは書かない。見た目は見本（Artifact）と CDP の目視
- 判断は台帳 `.superpowers/sdd/2026-12-14-combat-tempo-step4/progress.md` に `Ruling:` 行で残し、最後に `docs/superpowers/ledgers/` に写す

## Review Focus

1. 古いセーブ（`bestFallen` が無い・壊れた値）→ 記録なしとして読み、落ちない。Task 6 にテスト
2. 守り切るで 3 人以上倒れて勝った → 評価なし。今までの記録より悪い回は記録を書き換えない。Task 6 にテスト
3. 説得・開始時の加入で加わった仲間が戦闘中に倒れる → 倒れた人数に数える（`side === 'player' && retired`）。Task 6 にテスト
4. 守り切る以外のステージでは `bestFallen` を書かず、時間の評価は今のまま。Task 6 にテスト
5. 想定レベルを将来変えたのに加入のレベルを直し忘れる → テストが落ちる。Task 2

---

### Task 1: 通しの帯を ±3 にする

**Files:**
- Modify: `src/core/balance-measure.ts:335`（`ARRIVAL_BAND`）
- Test: `src/core/balance-measure.test.ts`（`throughVerdict` の describe）
- Modify: `README.md:117`（「−1〜+1」の説明）

- [ ] **Step 1: テストを足す** — `it('ARRIVAL_BAND は −3〜+3（依頼者 2026-12-14）', () => expect(ARRIVAL_BAND).toEqual([-3, 3]))`
- [ ] **Step 2: 落ちることを確かめる** — `npx vitest run src/core/balance-measure.test.ts` が FAIL（`[-1, 1]`）
- [ ] **Step 3: `ARRIVAL_BAND` を `[-3, 3]` にし、コメントの理由を「レベル不足は依頼者が許容（2026-12-14）」に直す**
- [ ] **Step 4: 通ることを確かめる** — 同じコマンドが PASS
- [ ] **Step 5: README の通しの帯の説明を −3〜+3 にし、「想定レベルは切り捨てで決めたので差は 0 以上 1 未満」の文を、今の実情（工程 1〜3 で経験値の入り方が変わり、着くレベルは想定より低い。依頼者が許容）に直す**
- [ ] **Step 6: コミット** — `feat: 通しの帯（着いたときの平均Lv − 想定Lv）を ±3 にする`

### Task 2: 途中で加わる仲間を想定レベルで加える

**Files:**
- Modify: `assets/stages/stage2.json`〜`stage9.json`（`joins[].level`・`villages[].effect.level`（recruit）・`persuasions[].level`）
- Test: `src/engine/stage-limits.test.ts`（新しい describe）
- Modify: `README.md`（ステージの項 312 行あたり、加入のレベルの決まり）

**Interfaces:**
- Consumes: `testRegistry()`、`StageDef` の `joins`・`persuasions`・`villages`（`effect.type === 'recruit'` のとき `effect.recruit` に `unitId`・`level`。読み込み後の形は `src/engine/registry.ts:278-289` の `checkRecruit` を参照）

- [ ] **Step 1: テストを足す** — `describe('加わったときのレベル')` に `it('開始時・村・説得で加わる仲間は、そのステージの expectedLevel で加わる')`。全ステージの全加入（joins・recruit・persuasions）について `expect(level, \`${stage.id} の ${unitId}\`).toBe(stage.expectedLevel)`
- [ ] **Step 2: 落ちることを確かめる** — `npx vitest run src/engine/stage-limits.test.ts` が FAIL（stage2 の ally05 が 2）
- [ ] **Step 3: 11 人の `level` を設計書 1 節の表の値にする** — stage2 ally05・ally16 = 5、stage3 ally07 = 7、stage4 ally09 = 9、stage5 ally12 = 11、stage6 ally06・ally10 = 12、stage7 ally11 = 13、stage8 ally08・ally14 = 15、stage9 ally15 = 16
- [ ] **Step 4: 通ることを確かめる** — 同じコマンドが PASS。続けて `npm test` が全部通る（加入のレベルを決め打ちしたテストが落ちたら、期待値を新しい値に直し、台帳に `Ruling:` を書く）
- [ ] **Step 5: README のステージの項に「途中で加わる仲間（joins・村の recruit・説得）は、そのステージの `expectedLevel` で加わる（2026-12-14 依頼者。後から加わる仲間が育つ機会をそろえるため。`stage-limits.test.ts` が見る）」を足す**
- [ ] **Step 6: コミット** — `feat: 途中で加わる仲間を、そのステージの想定レベルで加える`

### Task 3: 測って依頼者に報告する（チェックポイント。ここで止まる）

**Files:**
- Create: `docs/superpowers/specs/2026-12-14-combat-tempo-step4-results.md`

- [ ] **Step 1: 通しとステージごとの測定を流す** — `npm run balance -- --through --json <scratchpad>/step4-join.json`（バックグラウンド、約 20 分）
- [ ] **Step 2: ステージの帯から外れたステージがあれば、そのステージだけ 80 シードで流す** — `npm run balance -- --stages <ids> --seeds 80`
- [ ] **Step 3: 結果の文書を書く** — 設計書の「変える前」と並べた表（勝率・想定−2・倒れた・着いたときの平均Lv・遊び直し・判定）と、stage10 に着いたときの仲間ごとの平均Lv
- [ ] **Step 4: コミット** — `docs: 工程 4 の加入のレベルを変えたあとの測定を書く`
- [ ] **Step 5: 依頼者に報告して止まる** — 決めてもらうこと: ①ステージの帯から外れたステージを調整するか ②遊び直しの数え方（A: 想定 −3 に届くまで／B: 今のまま）。返事を受けてから Task 4 以降へ進む

### Task 4: 遊び直しの数え方（Task 3 で依頼者が A を選んだときだけ）

**Files:**
- Modify: `src/core/balance-measure.ts`（`playThrough` の `countReplays` 呼び出し）
- Test: `src/core/balance-measure.test.ts`
- Modify: `README.md:117`

**Interfaces:**
- Produces: `replayTarget(expectedLevel: number): number` を `balance-measure.ts` から export。`expectedLevel + ARRIVAL_BAND[0]` を返す（1 未満なら 1）

- [ ] **Step 1: テスト** — `expect(replayTarget(18)).toBe(15)`、`expect(replayTarget(1)).toBe(1)`
- [ ] **Step 2: 落ちることを確かめる** — `npx vitest run src/core/balance-measure.test.ts`
- [ ] **Step 3: `replayTarget` を書き、`playThrough` の `countReplays(..., stage.expectedLevel, seed)` を `replayTarget(stage.expectedLevel)` にする**
- [ ] **Step 4: 通ることを確かめる**
- [ ] **Step 5: README の遊び直しの説明を「平均レベルが想定 −3（通しの帯の下端）に届くまで」に直す**
- [ ] **Step 6: コミット** — `feat: 遊び直しを、平均Lv が通しの帯の下端に届くまでの回数で数える`

B のとき、また ①で調整すると決まったときは、依頼者の指示を台帳に書き、調整は別のタスクとして計画に足してから進める。

### Task 5: ニナの `xpRate` を決める

**Files:**
- Modify: `assets/units/ally16.json`（`xpRate`）
- Modify: README（`xpRate` の項にニナの値と決め方）

- [ ] **Step 1: 候補を測る** — Task 3 の JSON で、stage10 に着いたときのニナの平均Lv と、ほかの 14 人の中央値の比を出す。比が 0.7 未満なら `xpRate` を上げ、`npm run balance -- --through --json <path>` で測り直す（1 本ずつ、20 分ほど）。候補は 0.7 から始め、比が 0.7〜0.8 に入る値にする
- [ ] **Step 2: 決めた値を入れ、`npm test` を流す**（`xpRate` を決め打ちしたテストがあれば期待値を直し、台帳に書く）
- [ ] **Step 3: 結果の文書に、測った候補と比の表を足す**
- [ ] **Step 4: コミット** — `feat: ニナの経験値の倍率を上げ、ほかの仲間の 7〜8 割のレベルで着くようにする`

### Task 6: 守り切るステージの評価の見本（チェックポイント）

**Files:**
- Create: スクラッチパッドに見本の HTML（ゲームの描画と同じ文字の大きさ・色。`RANK_COLOR`・`RANK_LABEL` を使う）

- [ ] **Step 1: 見本を作って Artifact で公開する** — 結果の画面の見出しの下（今は時間と評価を出す場所、y=88）と、ステージの一覧の左上（「金 1分58秒」の場所）の 2 か所について、状態ごと: 今回 0 人（金）・1 人（銀）・2 人（銅）・3 人以上（評価なし）・記録を更新したとき・記録なし（一覧）。文言の案: 結果「倒れた 仲間 0人 金」、一覧「金 倒れた 0人」
- [ ] **Step 2: 依頼者に見てもらい、決まった見た目と文言を台帳に書く。承認を受けてから Task 7 へ**

### Task 7: 守り切るステージの評価を入れる

**Files:**
- Modify: `src/ui/clear-time.ts`、`src/ui/flow.ts`、`src/save/save.ts`、`src/ui/screens.ts`
- Test: `src/ui/clear-time.test.ts`、`src/ui/flow.test.ts`、`src/save/save.test.ts`
- Modify: `README.md:29`

**Interfaces:**
- Produces（`clear-time.ts`）: `rankForFallen(fallen: number): Rank | null`（0 → gold、1 → silver、2 → bronze、3 以上 → null）
- Produces（`save.ts`）: `SaveData.bestFallen: Record<string, number>`（ステージ ID → 勝った回の倒れた仲間の最少。survive のステージだけ書く）。`newSave` は `{}`
- Produces（`flow.ts`）: `ClearRecord` に `fallen: number; bestFallen: number | null; prevBestFallen: number | null; isFallenRecord: boolean` を足す（survive 以外は `bestFallen`・`prevBestFallen` が null、`isFallenRecord` が false）

- [ ] **Step 1: `rankForFallen` のテスト** — 0・1・2・3・5 で gold・silver・bronze・null・null
- [ ] **Step 2: `save.ts` のテスト** — `bestFallen` の無い旧セーブ → `{}`。0 以上の整数だけ残し、負・小数・文字・知らないステージ ID は捨てる（`bestTimes` と同じ扱い。0 は残す）
- [ ] **Step 3: `flow.ts` のテスト** — survive のステージで、倒れた仲間 2 人（`side: 'player', retired: true`。うち 1 人は `battle.joined` に入った仲間）で勝つ → `clear.fallen` 2、`save.bestFallen[id]` 2。前の記録 1 で今回 2 → 記録は 1 のまま、`isFallenRecord` false。前の記録 2 で今回 0 → 0 に更新。reach のステージ（stage1）→ `bestFallen` に書かない、`bestTimes` は今までどおり
- [ ] **Step 4: 落ちることを確かめる** — `npx vitest run src/ui/clear-time.test.ts src/ui/flow.test.ts src/save/save.test.ts`
- [ ] **Step 5: 実装** — `rankForFallen` を書く。`applyStageClear` で `battle.units` の `side === 'player' && retired` を数え、`stage` の勝ちの条件が survive のときだけ `bestFallen` を少ない方に更新（`applyStageClear` は stageId しか受け取らないので、`reg.stages` から引く）。`save.ts` に `bestFallen` の読み込み
- [ ] **Step 6: 通ることを確かめる** — 同じコマンドが PASS、`npm test` が全部 PASS
- [ ] **Step 7: 描画** — `drawResult` と、ステージの一覧（`screens.ts:120` あたり）で、survive のときに Task 6 で決めた見た目を出す。`npm run dev` を CDP で開き、stage2 をクリアした状態の結果の画面と一覧を撮って見本と見比べる（README の CDP 手順）
- [ ] **Step 8: README の 29 行（守り切るは評価を出さない）を、倒れた人数の評価に直す。`clear-time.ts` の `hasTimeRank` のコメント「工程 4 で決める」も直す**
- [ ] **Step 9: コミット** — `feat: 守り切るステージに、倒れた仲間の数で金・銀・銅を出す`

### Task 8: 仕上げ

**Files:**
- Modify: `docs/superpowers/specs/2026-12-14-combat-tempo-step4-results.md`、`HANDOVER.md`、`CLAUDE.md`（変わった所があれば）
- Create: `docs/superpowers/ledgers/2026-12-14-combat-tempo-step4.md`（台帳の写し）

- [ ] **Step 1: `npm test` と `npm run build` が通ることを確かめる**
- [ ] **Step 2: 最終の `npm run balance -- --through` を流し、結果の文書に最終の表を書く**（Task 3 から値が変わっていなければ省いて、その旨を書く）
- [ ] **Step 3: 最終レビュー** — reviewer は fable を指定（月の上限で失敗したら opus にし、台帳に書く）。Critical・Important・Minor を直す（絵の変更は無い）
- [ ] **Step 4: HANDOVER の `## 進捗` を今の状態にし、台帳を写す**
- [ ] **Step 5: コミット** — `docs: 工程 4 の結果・台帳・進捗を書く`
- [ ] **Step 6: 依頼者に報告** — 確認事項は最後にまとめて
