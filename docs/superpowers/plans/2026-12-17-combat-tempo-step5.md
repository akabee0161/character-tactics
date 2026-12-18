# 戦闘のテンポ 工程 5 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 依頼者の試遊を受けて、測る道具を人の遊び方に近づけ、ステージ 1〜5 をレベル上げなしで進める難しさに、6〜10 を「工夫すれば勝て、勝てなければレベル上げで勝てる」難しさにし、遠距離の敵・勧誘・ニナ・画面 3 件を直す。

**Architecture:** ボット（`src/core/balance.ts`）に人の操作の遅れを標準で入れ、通しの測定（`src/core/balance-measure.ts`）に負けの合計と片側の帯を足す。出撃の上限はステージから導く関数にする（`src/core/sortie.ts`）。難しさの調整は assets の JSON（敵の定義・ステージ）で行い、遅れありボットの通しで測って決める。

**Tech Stack:** TypeScript、Vitest、vite-node（`npm run balance`）、Canvas2D

**Spec:** `docs/superpowers/specs/2026-12-17-combat-tempo-step5-design.md`

## Global Constraints

- ボットの操作の遅れ: 移動の指示は全員を合わせて **0.5 秒に 1 回**、必殺技は全員を合わせて **1 秒に 1 回**まで。これを標準のボットにする
- 判断の基準は**通しの測定**。ステージごとの測定は補助
- 帯は**片側**: 易しすぎ（上端）は判定しない。厳しすぎ・壊れ（下端）だけを判定する（依頼者の合意）
- 通しの負けの合計: 中央値 **2〜4 回**を目安とし、判定は **4 回を超えたら**帯の外。ステージ 2〜5 の負けの中央値は **0**
- ステージ 1（チュートリアル）の敵・波は変えない
- 経験値の入り方（`growth.json` の `hitXp`・`damagedXp`・`assistRatio` など、ニナ以外の `xpRate`）は変えない。ニナの直しだけ `healXp` と ally16 の `xpRate` を変えてよい
- 射程・仲間の guard・resist・成長は変えない
- 弓兵（`yumihei*`）とまじない師（`majinaishi*`）は**同じステージに混ぜない**（私の判断で「極力同時に出さない」を、検査できる形「1 ステージに遠距離の敵は 1 種類」にした）。物理（ならず者・盾持ち）と魔法の混在はよい
- 勧誘で場に加わる仲間の枠を、最初の出撃から空けておく（ステージ 6・8 は出撃 7 人）
- ゲーム内の文字は漢字仮名交じり（CLAUDE.md）
- 依頼者への説明・表の説明では「遊び直し」と書かず「レベル上げ」と書く（コードの `replays` と既存の表の列名はそのままでよい）
- 開発中に `npm run balance` を流してよい（この工程はバランスそのものを直す）。`npm test` は省かない

## Review Focus

- 交戦中・遅れの待ち中に移動を出せない味方がいても、ほかの味方の移動が飢えない（同じ人ばかり選ばれない）→ Task 1 のテスト「最後の指示から長い人を先に出す」
- 通しが途中で打ち切られた（cleared:false）通しの負けの数え方 → Task 2 のテスト「打ち切られた通しは試行の全部を負けに数える」
- 勧誘のあるステージで、外せない仲間（`lockedIds`）と説得役だけで上限を超える → Task 3 のテスト「必ず出す仲間が上限を超えたらエラー」
- 出撃の上限が 7 のステージで、既存のセーブの「前回の出撃」が 8 人 → Task 3 のテスト「前回 8 人でも 7 人に切る」
- 勧誘で加わった仲間が、倒れた仲間を含めても下の段の枠（`MAX_PARTY` 8）に収まる → Task 3 のテスト「7 人出撃・1 人倒れたあと加入しても場に出る」

---

### Task 1: ボットに人の操作の遅れを入れる

**Files:**
- Modify: `src/core/balance.ts`（`botCommands`・`runBattle`・冒頭の説明）
- Test: `src/core/balance.test.ts`

**Interfaces:**
- Produces:
  - `export type BotLag = { moveGap: number; skillGap: number }`
  - `export const HUMAN_LAG: BotLag = { moveGap: 0.5, skillGap: 1 }`
  - `export const NO_LAG: BotLag = { moveGap: 0, skillGap: 0 }`
  - `export type LagClock = { nextMoveAt: number; nextSkillAt: number }`
  - `botCommands(state, tick, memory?, delays?, lag: BotLag = NO_LAG, clock: LagClock = { nextMoveAt: 0, nextSkillAt: 0 }): SimCommand[]`（既存のテストが遅れなしで通るよう、`botCommands` の既定は `NO_LAG`）
  - `runBattle(reg, stage, party, seed, sortie?, lag: BotLag = HUMAN_LAG): BattleOutcome`（測定の既定は遅れあり）

試しの作り（ブランチ `spike/bot-operation-lag` のコミット）を参考にしてよい。環境変数の切り替えは入れない。

- [ ] **Step 1: 失敗するテストを書く**（`balance.test.ts` に `describe('操作の遅れ')`）
  - `遅れありでは、1 tick に出す move は 1 つまで`: 味方 3 人・敵 1 体のステージで `botCommands(state, 0, mem, new Map(), HUMAN_LAG, clock)` の move の数が 1
  - `move を出したら moveGap が過ぎるまで次の move を出さない`: 上の直後、`state.time` を 0.49 に進めて呼ぶと move 0、0.5 で 1
  - `目標が変わった人を、出し直しの人より先に出す`
  - `最後の指示から長い人を先に出す`: 3 人とも出し直しの時、`memory` の tick が最も古い人の uid の move が出る
  - `必殺技は skillGap が過ぎるまで次の人のを出さない`: 2 人が技を使える状態で 1 回目は 1 つ、`time` 0.99 で 0、1.0 で 1
  - `NO_LAG では今までどおり全員に move を出す`
- [ ] **Step 2: `npx vitest run src/core/balance.test.ts` で失敗を確かめる**
- [ ] **Step 3: 実装する**。遅れありのときは出したい move を集め、優先（目標が変わった＝0、出し直し＝1）→ 最後の指示からの tick が大きい順で 1 つだけ出し、その人だけ `memory` を更新する。必殺技は `clock.nextSkillAt` まで出さない。冒頭のボットの説明に遅れの決まりを足す
- [ ] **Step 4: `npx vitest run src/core/balance.test.ts` が通る。`npm test` も通る**（遅いテスト `balance.slow.test.ts` の期待値が遅れで変わる場合は、`npm run test:full` で確かめ、期待値の直しは Task 2 でまとめる）
- [ ] **Step 5: コミット** `feat: ボットに人の操作の遅れ（移動 0.5 秒・必殺技 1 秒）を入れて標準にする`

### Task 2: 通しの負けの合計と、片側の帯

**Files:**
- Modify: `src/core/balance-measure.ts`、`tools/balance.ts`、`tools/balance-report.ts`（通しの表に負けを出す）
- Test: `src/core/balance-measure.test.ts`

**Interfaces:**
- Consumes: Task 1 の `runBattle`（既定で遅れあり）
- Produces:
  - `export function lossesOf(run: ThroughRun): number` — cleared なら `attempts - 1`、打ち切りなら `attempts`
  - `export type LossStat = { runs: number; medianTotal: number; medianEarly: number }`（early はステージ 2〜5）
  - `export function summarizeLosses(runs: ThroughRun[][]): LossStat`
  - `export const LOSS_MAX = 4`、`export const EARLY_STAGE_IDS = ['stage2', 'stage3', 'stage4', 'stage5']`
  - `export function lossVerdict(s: LossStat): string[]` — `medianTotal > LOSS_MAX` で `'負けの合計'`、`medianEarly > 0` で `'序盤の負け'`
  - `export function formatLossTable(s: LossStat): string`
  - `anyOutOfBand(stageStats, throughStats, loss?: LossStat)`

- [ ] **Step 1: 失敗するテストを書く**
  - `lossesOf: クリアしたステージは attempts − 1、打ち切られた通しは試行の全部を負けに数える`
  - `summarizeLosses: 通しごとに合計し、中央値を出す。early はステージ 2〜5 だけ`
  - `lossVerdict: 合計の中央値 4 は帯の中、5 は帯の外。序盤 0 は中、1 は外`
  - `stageVerdict は片側: 勝率が下限を超えて高い・倒れた 0・ピンチ 0 は帯の外にしない`
  - `throughVerdict: 着いたときの平均Lv が想定より 1 を超えて低いときだけ帯の外。高いのは中`
- [ ] **Step 2: 失敗を確かめる** `npx vitest run src/core/balance-measure.test.ts`
- [ ] **Step 3: 実装する**
  - `stageVerdict` を片側にする: 勝率は下限だけ（`WIN_BAND` の代わりに `winFloorOf(stageId)`: ステージ 2〜5 は 90、6〜10 は 60）、想定−2 は `belowBandOf` の下限だけ、倒れた・ピンチ・敵なし・最長の敵なし・時間切れは上限だけ。クリアの秒は両側のまま（長すぎ・短すぎは壊れの目安）
  - `STAGE_TARGETS` の fallen を上限として使う値に直す: stage2 0.5、stage3 0.5、stage4 0.7、stage5 0.9、stage6 1.2、stage7 1.4、stage8 1.6、stage9 1.8、stage10 2.0（`fallenBandOf` は `[0, fallen]` を返す）。below は今の値のまま下限（below − 10）だけ見る
  - `ARRIVAL_BAND` を `[-1, Infinity]` にする（想定レベルを着くレベルに合わせ直すので、1 を超えて下回ったらずれ）
  - 帯の値は仮。Task 6・7 の測定で依頼者に示し、直したらこのファイルの注釈に日付と理由を書く
  - CLI: `--through` のとき通しの表の後に負けの表を出す。`--check` は `lossVerdict` も見る
- [ ] **Step 4: `npx vitest run src/core/balance-measure.test.ts` と `npm test` が通る。Task 1 で変わった遅いテストの期待値を直し、`npm run test:full` が通る**
- [ ] **Step 5: 今の develop の assets のまま、遅れありで測る** `npm run balance -- --through --seeds 40 --json <git 管理外の一時ファイル>` と `npm run balance -- --seeds 40`。結果を `docs/superpowers/specs/2026-12-17-combat-tempo-step5-results.md` の「変える前（遅れあり）」に表で書く
- [ ] **Step 6: コミット** `feat: 通しの負けの合計を数え、帯を片側にする`

### Task 3: 勧誘のあるステージは出撃の上限を減らす

**Files:**
- Modify: `src/core/sortie.ts`、`src/core/state.ts:135-152`、`src/core/balance-party.ts`、`src/ui/card-view.ts:178`、`src/main.ts`（`canChooseSortie` の呼び出し）
- Test: `src/core/sortie.test.ts`、`src/core/state.test.ts`、`src/core/events.test.ts`、`src/core/balance-party.test.ts`

**Interfaces:**
- Produces:
  - `export function sortieLimit(stage: StageDef): number` — `MAX_PARTY − （stage.persuasions の数 ＋ effect.type が 'recruit' の村の数）`、下限 1
  - `initialSortie`・`toggleSortie`・`randomSortie`・`createBattleState` の出撃の切り捨ては `sortieLimit(stage)` を使う。`canChooseSortie(stage, candidates)` は `candidates.length > sortieLimit(stage)`
  - `completeRecruit` の場の上限は `MAX_PARTY` のまま（下の段の枠は 8）

- [ ] **Step 1: 失敗するテストを書く**
  - `sortieLimit: 説得 1 つのステージは 7、説得も加入の村も無いステージは 8`
  - `initialSortie: 上限 7 のステージで、前回の出撃が 8 人でも 7 人に切る`
  - `toggleSortie: 上限 7 で 7 人選んでいると full`
  - `randomSortie: 必ず出す仲間が上限を超えたらエラー`（上限 7 で検査）
  - `events: 7 人出撃・1 人倒れたあと説得で加わると、場に足され benchedRecruits に入らない`
- [ ] **Step 2: 失敗を確かめる**
- [ ] **Step 3: 実装する**。出撃を選ぶ画面の「n / 8」も上限を出す
- [ ] **Step 4: 対象のテストと `npm test`、`npm run build` が通る**
- [ ] **Step 5: コミット** `feat: 勧誘で加わる仲間の枠を空けて出撃させる`

### Task 4: ニナのレベルを上がりやすくする

**Files:**
- Modify: `assets/units/ally16.json`（`xpRate`）、必要なら `assets/growth.json`（`healXp`）
- Test: なし（測定で決める）。`growth.test.ts` に `healXp` の固定値を見るテストがあれば合わせる

- [ ] **Step 1: 今の比を測る** `npm run balance -- --through --seeds 40 --no-stages`（フラグ名は `BALANCE_USAGE` に従う）の仲間ごとの表で、ステージ 10 に着いたニナの平均Lv ÷ ほかの仲間の中央値を出す
- [ ] **Step 2: 比が 0.7〜0.8 に入るまで直す**。先に `xpRate` を 1 にし、足りなければ `healXp` を上げる（`healXp` はニナ以外の回復役にも効くので、ほかに回復を持つ仲間がいないか `attack: "heal"` で確かめ、いれば影響を結果に書く）
- [ ] **Step 3: `npm test` が通る**
- [ ] **Step 4: 結果の文書に比と値を書いてコミット** `feat: ニナの経験値を、ほかの仲間の 7〜8 割まで上がるようにする`

### Task 5: 遠距離の敵の攻撃力と、1 ステージ 1 種類の決まり

**Files:**
- Modify: `assets/enemies/yumihei*.json`・`majinaishi*.json`（`power`、必要なら `growth.power`）、`assets/stages/stage6〜9.json`（弓兵とまじない師の混在をどちらかに寄せる）
- Test: `src/engine/stage-limits.test.ts`

- [ ] **Step 1: 失敗するテストを書く**（`stage-limits.test.ts`）
  - `1 つのステージ（初期の敵＋全部の波）に、yumihei 系と majinaishi 系の両方は出ない`（defId の `-数字` を除いた kind で判定）
  - `yumihei 系の定義は power・growth.power がそろっている。majinaishi 系も同じ`
- [ ] **Step 2: 失敗を確かめる**（今はステージ 6・7・8 で両方いる）
- [ ] **Step 3: 混在を直す**。どちらに寄せるかは、依頼者の試遊メモ（6 は物理と魔法の混在は残してよい、8 は弓が多い）から: ステージ 6・7 はまじない師に、ステージ 8 は弓兵に寄せる（私の判断。数は Task 6・7 で直す）
- [ ] **Step 4: 攻撃力の下げ幅を測って決める**。ステージ 2（弓兵）とステージ 6（まじない師）で、`power` を 0・−2・−4・−6 と下げて `npm run balance -- --stages stage2,stage6 --seeds 40` を流し、倒れた・勝率を表にする。下げ幅は「ステージ 2 の倒れた（勝った回の平均）が、敵の数を変えずに半分になる量」を目安に選ぶ（私の判断）
- [ ] **Step 5: テストと `npm test` が通る**
- [ ] **Step 6: 結果の文書に表と選んだ値を書いてコミット** `feat: 弓兵とまじない師の攻撃力を下げ、1 ステージに 1 種類にする`
- [ ] **Step 7: 止まる（チェックポイント）**。依頼者に下げ幅の表と選んだ値を示し、続けてよいか聞く

### Task 6: ステージ 2〜5 をレベル上げなしで進める難しさにする

**Files:**
- Modify: `assets/stages/stage2〜5.json`（`expectedLevel`・`enemyLevel`・`enemies`・`waves`・`parTimes`）、`src/core/balance-measure.ts` の `STAGE_TARGETS` の注釈（値を直したら）

- [ ] **Step 1: 通しで着くレベルを測る** `npm run balance -- --through --seeds 40`。各ステージに着いたときの平均Lv を整数に切り捨てた値を `expectedLevel` にする（ステージ 2 から順に。前のステージを直すと後に着くレベルが変わるので、1 つ直すたびに測り直す）
- [ ] **Step 2: ステージ 2 を直す**。遠距離の敵（弓兵）の数を減らし、波の敵を減らすか `enemyLevel` を下げ、`npm run balance -- --stages stage2 --seeds 40` で勝率 90% 以上・倒れた 0.5 以下にする。`npm run hits -- stage2` で、想定レベルの仲間の通常攻撃で倒す回数が 2〜4 回に入るのを確かめる
- [ ] **Step 3: ステージ 3・4・5 を同じく直す**（倒れたの上限は Task 2 の値）
- [ ] **Step 4: 通しを測る**。ステージ 2〜5 の負けの中央値が 0、ステージ 2〜5 のレベル上げの中央値が 0 になるのを確かめる。`parTimes` は勝った回の秒に合わせて直す（工程 3 の決め方に従う。`docs/superpowers/specs/2026-12-13-combat-tempo-step3-design.md`）
- [ ] **Step 5: `npm test` が通る**（ステージのデータを見るテストの期待値が変わるなら直す）
- [ ] **Step 6: 結果の文書に変える前・後の表を書いてコミット** `feat: ステージ 2〜5 をレベル上げなしで進める難しさにする`
- [ ] **Step 7: 止まる（チェックポイント）**。依頼者がプレビューで遊んで判断する（push・PR は依頼者の指示があってから）

### Task 7: ステージ 6〜10

**Files:**
- Modify: `assets/stages/stage6〜10.json`、`STAGE_TARGETS` の注釈

- [ ] **Step 1: 通しで着くレベルを測り、`expectedLevel` を合わせ直す**（Task 6 Step 1 と同じ決め方）
- [ ] **Step 2: ステージ 6 を直す**。遠距離の敵（Task 5 でまじない師に寄せた）の数を減らす。物理と魔法の混在は残す
- [ ] **Step 3: ステージ 8 を直す**。弓兵を減らし、敵が来る方向を減らす（波の出る位置を 2 方向までにする。私の判断）
- [ ] **Step 4: ステージ 7・9・10 を、帯の下端（Task 2）と負けの合計（中央値 4 以下）に入るよう直す**。ステージ 10 はレベル上げで勝てるようになる（`countReplays` の中央値 3 以下）ことも見る
- [ ] **Step 5: 通しを測る**。負けの合計の中央値が 2〜4、序盤の負け 0、すべて帯の中（`npm run balance -- --through --check`）
- [ ] **Step 6: `npm test` と `npm run test:full` が通る**
- [ ] **Step 7: 結果の文書に表を書いてコミット** `feat: ステージ 6〜10 を、工夫すれば勝ちレベル上げでも勝てる難しさにする`
- [ ] **Step 8: 止まる（チェックポイント）**。依頼者が遊んで判断する

### Task 8: 画面の直し 3 件

**Files:**
- Modify: `src/ui/screens.ts`（配置の画面の文字・勝ちの条件の札）、`src/ui/layout.ts`（札の位置）、`src/core/party.ts`（`partyIds` の並び）
- Test: `src/core/party.test.ts`、`src/ui/layout.test.ts`

**Interfaces:**
- Produces: `partyIds` の並びは、加入しない仲間を `reg.stages[0].roster` の並び（ロラン・イネス・ミスト・ガウ）で先に、続けて加入しない残り、続けて members

- [ ] **Step 1: 配置の画面の 2 行を消す**（`screens.ts` の「黄色い 線より 下に 仲間を 置こう」「下の 顔や 敵を 押すと 強さが 見られる」）。描画なのでテストは書かない
- [ ] **Step 2: 失敗するテストを書く** `partyIds: 加入しない仲間はステージ 1 の roster の並び（roran が先頭）`
- [ ] **Step 3: 実装して `npx vitest run src/core/party.test.ts` が通る**
- [ ] **Step 4: 勝ちの条件の札の見本を作る**。配置の画面を、今の札の位置と、別の場所に置いた案 2〜3 つ（例: 消した 2 行の跡・画面上の見出しの帯）で並べた見本を Artifact に出し、依頼者に選んでもらう（UI の細部は見本で合わせる、依頼者の決まり）
- [ ] **Step 5: 止まる（チェックポイント）**。依頼者が場所を選ぶまで札は作らない
- [ ] **Step 6: 選ばれた場所に札を移す**。位置の計算を `layout.ts` に置くならそのテストを書く（`conditionCardY` が不要になれば消し、テストも消す）。README の CDP 手順でヘッドレスブラウザで撮って確かめる
- [ ] **Step 7: `npm test`・`npm run build` が通る。コミット** `feat: 配置の画面の説明文を消し、勝ちの条件の札を移し、仲間の一覧をロランから並べる`

### Task 9: 正典と引き継ぎ

**Files:**
- Modify: `README.md`（「難易度を測る」: 遅れありボット・通しの負けの表・片側の帯・`--check`）、`CLAUDE.md`（`npm run balance` の説明に通しの負けを足す）、`HANDOVER.md`（`## 進捗`）
- Create: `docs/superpowers/ledgers/2026-12-17-combat-tempo-step5.md`（進捗台帳の写し）

- [ ] **Step 1: README と CLAUDE.md を今の動きに直す**
- [ ] **Step 2: HANDOVER.md の `## 進捗` を工程 5 の状態に直す**（`~/.claude/rules/progress.md` の書式）
- [ ] **Step 3: 台帳を写してコミット** `docs: 工程 5 の結果・台帳・進捗を書く`
