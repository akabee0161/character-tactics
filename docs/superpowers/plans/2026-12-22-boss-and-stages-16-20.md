# ボス戦とステージ 16〜20（工程 3）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ステージ 20 で大魔法使いザルバ（よけられる大魔法を使うボス）と戦え、ステージ 16〜19 を通ってそこへ着けるようにする。

**Architecture:** 大魔法は `src/core/spell.ts` に置き、数字は敵の定義の `spell`、進行中の 1 つは `BattleState.spell` が持つ。ダメージは今の `applyDamage` を通すので、魔法防御・結界・踏ん張るはそのまま効く。勝ちの条件に `boss`、敵の AI に `static` を足す。残りは JSON（ステージ・敵・会話）。

**Tech Stack:** TypeScript・Vite・Vitest・Canvas2D

**Spec:** `docs/superpowers/specs/2026-12-21-stages-11-20-design.md`（この計画は工程 3 だけ）

**2 部に分ける。** 第 1 部（Task 1〜6）はボス戦だけ。終えたら止まり、依頼者がボス戦を試遊する。第 2 部（Task 7〜10）はステージ 16〜19 と通しの調整で、試遊の感想を受けてから始める。

## Global Constraints

- 第 1 部のブランチは `feat/boss-battle`（`origin/develop` から）。第 2 部は、第 1 部がマージされた後の `origin/develop` から `feat/stages-16-19`。push と PR は依頼者の指示があったときだけ、`develop` へ。`main` へは出さない
- ゲーム内の文字は漢字仮名交じり（常用漢字中心、低学年でも読める語）。文節の間に半角の空白を入れる
- ステージ 1〜14 の JSON は変えない。ステージ 15 は `outro` の「つづく……」だけ外す。今ある敵の定義は変えない
- 新しい絵は描かない。タイルは今ある `tile-*.png` だけ。ザルバの絵は `boss01-map.png`・`boss01-face.png`・`boss01-face-small.png`
- 最初の敵は 16 体まで、1 つの波は 8 体まで。弓兵（`yumihei*`）とまじない師（`majinaishi*`）を同じステージに混ぜない。`enemyLevel`・`expectedLevel` は遊ぶ順に下がらない
- 最初の敵は、2 体以上いる種類は見た目を 2 つ以上使い、同じ見た目を続けて並べない。波の `defId` は番号なしだけ
- `survive` のステージは、敵を四方から出さない（上の側だけ）。盾持ちばかりにせず、敵の種類を混ぜる
- 出撃は 8 人（加入・説得の村は使わない）。マップは 16 列 × 23 行、`cell` 32、`placement.minY` 528
- `SAVE_VERSION` は上げない
- 難しさは依頼者の試遊を正とする。測定の数字は、おかしい所を見つけるために使う。帯に入らないときは、この計画を実行する側が値を選び、最後にまとめて報告する（途中で聞かない）
- 描画コードにはユニットテストを書かない（CLAUDE.md）。見た目はブラウザで撮って確かめる
- 依頼者への説明では、クリア済みのステージを遊び直して経験値を稼ぐことを「レベル上げ」と書く

## Review Focus

1. 近接の仲間を赤い丸の外へ逃がした → 近くの敵へ自分から詰め寄る動きで、丸の中へ戻ってしまわない → Task 2 のテスト
2. 引きつける（`hikitsukeru`）を使った → ボスが持ち場から歩き出さない → Task 1 のテスト
3. 大魔法が落ちる tick でボスが倒れた → 魔法は落ちず、勝ちになる → Task 2 のテスト
4. 村の会話・レベルアップのカードで戦闘が止まった → 予告の残り時間が減らない → Task 2 のテスト
5. マップのどこに赤い丸が出ても（柱や祭壇の横でも）、一番遅い仲間が真ん中から歩いて出られる → Task 5 のテスト

## ファイルの割り当て

| ファイル | 役目 |
|---|---|
| `src/core/spell.ts`（新規） | 大魔法の狙い・予告・着弾。純ロジック |
| `src/render/battle/spell-circle.ts`（新規） | 赤い丸の描画 |
| `src/dev/trial.ts`（新規） | `?trial=<ステージ>` で、そのステージから試遊する |
| `src/engine/schema/stage-rules.ts`・`units.ts`・`stage.ts` | `static`・`boss`・`spell` の読み込みと検査 |
| `src/core/ai.ts`・`sim.ts`・`objectives.ts`・`state.ts`・`types.ts` | 動かない AI、勝ちの判定、進行へのつなぎ込み |
| `src/balance/bot.ts` | 丸をよける・ボスへ向かう |
| `assets/enemies/boss01.json`・`assets/stages/stage16〜20.json` | データ |

---

# 第 1 部: ボス戦

### Task 1: 動かない敵と、「ボスを倒せば勝ち」

**Files:**
- Modify: `src/engine/schema/stage-rules.ts`（`AiDef`・`AI_KINDS`・`VictoryCond`・`readAiDef`・`readVictory`）、`src/engine/schema/stage.ts`（検査）、`src/core/ai.ts`、`src/core/sim.ts`（`applyTaunts`）、`src/core/objectives.ts`、`src/render/objective-text.ts`
- Test: `src/engine/schema.test.ts`、`src/core/ai.test.ts`、`src/core/sim.test.ts`、`src/core/objectives.test.ts`、`src/render/objective-text.test.ts`

**Interfaces:**
- Produces: `AiDef` に `{ kind: 'static' }`、`VictoryCond` に `{ type: 'boss'; defId: string }`

- [ ] **Step 1: 失敗するテストを書く**

| テスト | 確かめること |
|---|---|
| schema: `static` を読める | `ai: { kind: 'static' }` が `{ kind: 'static' }` になる |
| schema: `boss` を読める | `victory: { type: 'boss', defId: 'narazumono' }` がそのまま読める（最初の敵に `narazumono` が 1 体） |
| schema: `boss` の相手がいない・2 体いる・`defId` が無い | どれもエラー。`path` は前の 2 つが `victory.defId` |
| ai: `static` は常に動かない | 目の前に仲間がいても、攻撃された後（`damagedBy` に入れる）でも `{ mode: 'idle', targetUid: null, goal: null }` |
| sim: 引きつけられても動かない | `ai: static` の敵の横（40px）で `tauntUntil` を立てて 120 tick 進めても `pos` が変わらず、`goalPos` が `null` |
| sim: 射程内の仲間は攻撃する | 射程に仲間を置くと `attack` の出来事が出る |
| objectives: `boss` | 相手が生きていれば `false`。相手だけ `retired` にすると、手下と出ていない波が残っていても `true` |
| objectives: 同時 | 同じ tick でロランとボスが倒れたら `defeat` |
| 文言 | 下の表どおり |

| 関数 | `boss` のとき |
|---|---|
| `victoryLabel` | `ボスを 倒せば 勝ち` |
| `victoryProgress` | `ボスの 体力 45%`（`hp / maxHp` の切り上げ。倒れたら `0%`） |
| `victoryHeading` | `ボスを 倒した！` |

- [ ] **Step 2: 落ちることを確かめる** — Run: `npx vitest run src/engine/schema.test.ts src/core/ai.test.ts src/core/sim.test.ts src/core/objectives.test.ts src/render/objective-text.test.ts`　Expected: 足した分だけ FAIL

- [ ] **Step 3: 実装する**
  - `readVictory` は `defId` を `requireString` で読む。最初の敵にちょうど 1 体いるかは `validateStageDef` が見る（波の敵は数えない）
  - `applyTaunts` は `u.ai.def.kind === 'static'` の敵を飛ばす
  - `isVictorious` の `boss`: 敵の側に、その `defId` で `!retired && hp > 0` のユニットがいなければ勝ち
  - `hasTimeRank` は直さない（`survive` 以外は時間で評価するので、`boss` は `reach` と同じになる）。`clear-time.test.ts` に `boss` が `true` になる 1 件を足す

- [ ] **Step 4: 通ることを確かめる** — Run: 上と同じコマンドと `npx tsc --noEmit`　Expected: PASS・エラー 0

- [ ] **Step 5: コミット** — `feat: 動かない敵と、ボスを倒せば勝ちの条件を足す`

### Task 2: 大魔法の仕組み

**Files:**
- Create: `src/core/spell.ts`、`src/core/spell.test.ts`
- Modify: `src/engine/schema/units.ts`（`EnemyDef.spell`）、`src/core/types.ts`、`src/core/state.ts`（初期値と `beginBattle`）、`src/core/sim.ts`（`step`・`closeIn`）
- Test: `src/engine/schema.test.ts`

**Interfaces:**
- Produces:

```ts
// units.ts
export type SpellDef = { radius: number; interval: number; warn: number; power: number };
// EnemyDef に spell?: SpellDef

// types.ts
export type PendingSpell = {
  casterUid: string; pos: Vec2; radius: number; power: number;
  /** 予告を出したシム時刻と、落ちるシム時刻 */
  startedAt: number; landsAt: number;
};
// BattleState に spell: PendingSpell | null と nextSpellAt: number | null
// SimEvent に { type: 'spellLanded'; pos: Vec2; radius: number }

// spell.ts
export function inSpell(spell: Pick<PendingSpell, 'pos' | 'radius'>, pos: Vec2): boolean; // 距離 <= 半径
export function pickSpellPos(players: readonly Unit[], casterPos: Vec2, radius: number): Vec2 | null;
export function updateSpell(state: BattleState): void;
```

- [ ] **Step 1: 失敗するテストを書く**

`schema.test.ts`: `spell` の 4 つの数字を読める。`warn` が `interval` 以上ならエラー（丸が 2 つ重なるため。`path` は `spell.warn`）。0 以下の数字はエラー。仲間の定義（`validateUnitDef`）に `spell` があればエラー。

`spell.test.ts`。敵の定義は、`testRegistry()` の `narazumono` に `spell: { radius: 48, interval: 8, warn: 3, power: 20 }` を足した写しを使う（本物のデータに頼らない）:

| テスト | 確かめること |
|---|---|
| 狙い | 3 人が固まり 1 人が離れているとき、丸の中心は固まりの中の 1 人の位置。人数が同じなら、使い手に近い方 |
| 倒れた仲間は数えない | `retired` の仲間だけが固まっている所は選ばない。生きている仲間がいなければ `null` |
| 時刻 | 戦闘開始から 7.9 秒では `spell` が `null`、8.1 秒では出ていて `landsAt - startedAt` が 3。落ちた後、次の予告は前の予告の 8 秒後 |
| 予告の間に動いた仲間 | 丸の `pos` は変わらず、外へ出た仲間の HP は減らず、中に残った仲間の HP は減る |
| 縁 | 中心から 48px ちょうどは当たり、48.1px は当たらない |
| 飛んでいる仲間 | 丸の中にいれば当たる |
| 軽くなる | 魔法防御 5 の仲間は 15。結界（`wardUntil`・`wardResist: 5`）があれば 10。踏ん張る（`funbaruUntil`）なら半分（7） |
| ボスが先に倒れた | 予告の間に使い手の `hp` を 0 にすると、落ちるはずの時刻を過ぎても誰の HP も減らず、`spell` は `null` |
| 同じ tick | 落ちる時刻の tick で使い手の `hp` が 0 になったら、落ちない |
| 止まっている間 | `pendingRecruit` を立てて `step` を 300 回呼んでも、`time`・`spell` が変わらない |
| 戻らない | 近接の仲間を丸の外の縁（中心から 52px）に置き、丸の中の 40px 先に敵を置いて指示を出さずに進めても、落ちるまで丸の中に入らない。落ちた後は詰め寄る |
| 始め直し | `beginBattle` の後は `spell`・`nextSpellAt` が `null` |

- [ ] **Step 2: 落ちることを確かめる** — Run: `npx vitest run src/core/spell.test.ts src/engine/schema.test.ts`　Expected: FAIL

- [ ] **Step 3: 実装する**
  - 使い手は、`spell` を持つ生きている敵のうち先に並んだ 1 体。丸は同時に 1 つだけ
  - `updateSpell` の順: 予告中なら、使い手が倒れていれば消す → `time >= landsAt` なら丸の中の生きている仲間へ `applyDamage` し、`spellLanded` を 1 つ出して消す。予告中でなければ、`nextSpellAt` が `null` のとき `time + interval` を入れ、時刻が来たら予告を出して `nextSpellAt` を `interval` 進める
  - `HitSource` は `attack: 'magic'`・`power: spell.power`・`pos: 丸の中心`・`bondBonus: 0`・`neraiuchi: false`・`ignoresGuard: false`。`power` は敵のレベルで変えない
  - 予告を出したとき、使い手の `attack` の出来事も出す（`targetPos` は丸の中心）。攻撃の動きは今の仕組みがそのまま再生する
  - `step` では `resolveAttacks` の後、`resolveRemoval` の前に呼ぶ
  - `closeIn`: 予告中で、今の位置が丸の外、次の位置が丸の中なら、その tick は動かない。プレイヤーが指示した移動は止めない

- [ ] **Step 4: 通ることを確かめる** — Run: `npm test && npx tsc --noEmit`　Expected: PASS。大魔法を持つ敵がまだいないので、今あるテストは 1 件も変わらない

- [ ] **Step 5: コミット** — `feat: 予告してから落ちる大魔法の仕組みを足す`

### Task 3: ボットに、よける動きとボスへ向かう動きを足す

**Files:**
- Modify: `src/balance/bot.ts`（先頭の説明も直す）
- Test: `src/balance/bot.test.ts`

**Interfaces:**
- Consumes: `inSpell`、`BattleState.spell`、`VictoryCond` の `boss`
- Produces: `export function escapePoint(grid: Grid, from: Vec2, spell: PendingSpell, flying: boolean): Vec2 | null`

- [ ] **Step 1: 失敗するテストを書く**

| テスト | 確かめること |
|---|---|
| `escapePoint` | 返る点は歩けるマスの中心で、丸の中心から `radius + 8` 以上離れている。壁の向こうの近いマスより、歩いて近いマスを選ぶ。どこにも出られなければ `null` |
| よける | 丸の中の仲間に、交戦中でも `move` が出る。行き先は丸の外 |
| 優先 | `HUMAN_LAG` で、丸の中の 1 人と目標が変わっただけの 1 人がいるとき、先に出るのは丸の中の人。0.5 秒に 1 回までの制限は守る |
| 入らない | 丸の外にいて、向かう敵が丸の中にいる仲間には `move` を出さない（移動中なら止める）。行き先の要る必殺技も、行き先が丸の中なら出さない |
| ボスへ | 勝ちの条件が `boss` のとき、近くに手下がいても目標はボス。ボス以外の条件では今までどおり |

- [ ] **Step 2: 落ちることを確かめる** — Run: `npx vitest run src/balance/bot.test.ts`　Expected: FAIL
- [ ] **Step 3: 実装する** — `escapePoint` は `computeFlowField(grid, from)` の `dist` が一番小さいマスを選ぶ（飛ぶ仲間は直線の距離）。逃げる `move` は `prio: -1`、鍵は `` `spell:${startedAt}` ``
- [ ] **Step 4: 通ることを確かめる** — Run: `npx vitest run src/balance`　Expected: PASS（大魔法の無いステージの結果は変わらない）
- [ ] **Step 5: コミット** — `feat: 測るボットが大魔法をよけ、ボスへ向かうようにする`

### Task 4: 赤い丸と着弾の見せ方

**Files:**
- Create: `src/render/battle/spell-circle.ts`
- Modify: `src/render/battle/draw-battle.ts`、`src/render/battle/palette.ts`（色）、`src/render/effects.ts`（`spellLanded`）、`src/render/battle/fx-draw.ts`
- Test: `src/render/effects.test.ts`

**Interfaces:**
- Produces: `export function drawSpellCircle(ctx: CanvasRenderingContext2D, state: BattleState): void`、`Effect` に `{ kind: 'spellBlast'; pos: Vec2; radius: number; ttl: number }`

- [ ] **Step 1: 失敗するテストを書く** — `spellLanded` を渡すと `spellBlast` が 1 つ増え、`pos`・`radius` が同じで `ttl` が `SPELL_BLAST_DURATION`（0.5 秒）
- [ ] **Step 2: 落ちることを確かめる** — Run: `npx vitest run src/render/effects.test.ts`　Expected: FAIL
- [ ] **Step 3: 実装する**
  - 赤い丸: 半径いっぱいに薄い赤（不透明度 0.2）、縁は太さ 5 の赤とその外の太さ 2 の白。縁の濃さを `nowMs()` で明滅させる（0.6〜1.0）。内側に濃い赤（不透明度 0.35）の円を、`(time - startedAt) / (landsAt - startedAt)` × 半径で広げる。時間はシム時刻で測るので、会話の間は止まる
  - 波の警告（半径 26・「！」・残り秒）と見分けるため、文字は出さない
  - `drawBattle` では、地形と訪れた村の後、`drawVictoryMarker` の前に描く。暗いステージの側の枝でも、膜の後・`drawVictoryMarker` の前に描く
  - 着弾: 丸の大きさの白い円が 0.5 秒で赤く薄れて消える。画面は揺らさない
- [ ] **Step 4: 通ることを確かめる** — Run: `npm test && npm run build`　Expected: PASS（見た目は Task 5 で撮る）
- [ ] **Step 5: コミット** — `feat: 大魔法の予告の丸と着弾を描く`

### Task 5: ザルバとステージ 20

**Files:**
- Create: `assets/enemies/boss01.json`、`assets/stages/stage20.json`、`src/core/boss-stage.test.ts`
- Modify: `assets/lines/common.json`（ザルバに会ったときの `first:<仲間>:boss01` を、ロラン・ミスト・ガルムの 3 人分）、`src/engine/loader.test.ts`（敵 26・ステージ 16・並び）、`src/engine/registry.test.ts:450`、`src/balance/measure.ts` と `measure.test.ts`（`STAGE_TARGETS.stage20 = { fallen: 2.0, below: 45 }`）、`tools/shots-scenario.ts`

**Interfaces:**
- Consumes: Task 1〜4 の全部

- [ ] **Step 1: 失敗するテストを書く** — `src/core/boss-stage.test.ts`（本物の `stage20`・`boss01` を使う）
  1. 勝ちの条件が `{ type: 'boss', defId: 'boss01' }` で、`boss01` の AI が `static`、`fleeAtHpRatio` が `null`
  2. 弓兵が最初の敵にも波にもいない
  3. **1 回では倒れない:** 仲間の全員について、`expectedLevel − 1` の HP が `max(1, spell.power − 魔法防御)` より大きい
  4. **弾を続けて 4 発受けても倒れない:** 同じ仲間の全員で、弾のダメージ × 4 < HP
  5. **どこでも出られる:** 歩けるマス全部について、敵のいない戦場で一番遅い仲間（`speed` が最小の `UnitDef`）をマスの中心に置き、そこを中心に予告を出し、0.5 秒後（人が気づくまでの遅れ）に `escapePoint` へ `move` を出して落ちるまで進める。HP が 1 も減らない。落ちたマスがあれば、その座標を全部出す

- [ ] **Step 2: 落ちることを確かめる** — Run: `npx vitest run src/core/boss-stage.test.ts`　Expected: FAIL（`stage20` が無い）

- [ ] **Step 3: `boss01.json` を書く** — `sprites.map` は `garum.json` と同じ形（`frame` 48、`idle` 2 コマ 4fps・`walk` 4 コマ 8fps・`attack` 3 コマ 6fps）で、`sheet` は `boss01-map.png`。`role` の絵は `role-magic.png`。数字の出発点（伸びは全部 0 にし、書いた値がそのまま出るようにする）:

| 項目 | 値 | 項目 | 値 |
|---|---|---|---|
| `name` | ザルバ | `attack`・`range` | `magic`・170 |
| `maxHp` | 900 | `attackInterval` | 2.2 |
| `power` | 15 | `speed` | 0 |
| `guard`・`resist` | 4・6 | `fleeAtHpRatio`・`bowDamageCap` | `null`・`null` |
| `xpReward` | 40 | `color` | `#5a3a7a` |
| `spell` | `{ "radius": 48, "interval": 8, "warn": 3, "power": 34 }` | `skillId` | `null` |

- [ ] **Step 4: `stage20.json` を書く** — `order` 200、名前「大魔法使いの 間」、`enemyLevel` 21、`expectedLevel` 23、`parTimes` は仮に 100・115・140。`roster`・`defeat`・`placement` は `stage15.json` と同じ。

<!-- map:20 -->
```
tttttttttttttttt
twwwwwwwwwwwwwwt
t.C...aaaa...C.t
t.....bbbb.....t
t......cc......t
t..M...cc...M..t
t......cc......t
t......cc......t
t.P....cc....P.t
t......cc......t
t......cc......t
t..M...cc...M..t
t......cc......t
t.P....cc....P.t
t......cc......t
t......cc......t
t......cc......t
t......cc......t
t......cc......t
t......cc......t
t......cc......t
t......cc......t
tttttttttttttttt
```

  - 凡例: `t` wall-top・`w` wall-face・`.` floor-stone（歩ける）・`c` carpet（歩ける）・`M` magic-circle（歩ける）・`C` candelabra・`P` pillar・`a` altar-top・`b` altar-front。暗い膜は使わない（赤い丸を見やすくする）
  - ザルバは (256, 176)。最初の手下は 4 体: 盾持ち 2（見た目 2 種）を (208, 272)・(304, 272)、ならず者 2（見た目 2 種）を (112, 304)・(400, 304)。どれも `guard`、`sightRange` 140
  - 波は魔法陣 4 か所 (112, 176)・(400, 176)・(112, 368)・(400, 368) から順に、12 秒から 6 秒おきに 1 体ずつ 24 回。種類は ならず者 → 盾持ち → ならず者 → まじない師 → ならず者 → 盾持ち のくり返し（まじない師は 6 回に 1 回）
  - 始まりの会話（下書き）: ザルバ「よくぞ ここまで 来たな。」→ ガルム「おれを 操った 礼を しに 来た！」→ ミスト「床に 赤い 丸が 出たら、\n外へ 逃げて ください！」。ガルムの話し手は `ally17`、ザルバは `boss01`
  - 終わりの会話（下書き）: ザルバ「ばかな……。 この わしが……。」→ 地の文「黒い 霧が 晴れて、 空が 青く なった。」→ ロラン「終わった……。 みんな、 帰ろう！」→ 地の文「ゲームクリア！\nおめでとう！」

- [ ] **Step 5: 通す** — Run: `npm test && npm run build`　Expected: PASS。`boss-stage.test.ts` の 5 が落ちたら、その場所の柱を動かすか外す。予告の秒数は縮めない

- [ ] **Step 6: 測って、強さを合わせる** — Run: `npm run balance -- --stages stage20 --seeds 40`
  - 見る値: 勝率 60% 以上、倒れた 2.0 人以下、時間切れ 5% 以下、クリアの中央値 90〜150 秒
  - 直す順: HP（長さ）→ 波の間隔と数（忙しさ）→ `spell.power`（倒れすぎ・緊張感のなさ）。`boss-stage.test.ts` の 3・4 は守る。`radius`・`interval`・`warn` は設計の目安なので変えない
  - 測り終えたら `parTimes` を、クリアの中央値の 0.95・1.08・1.3 倍にする
  - `expectedLevel` 23 は仮。16〜19 ができてから Task 9 で決め直す

- [ ] **Step 7: 画面を見る** — `tools/shots-scenario.ts` にセーブ `boss20`（1〜15 をクリア済み、`stage20` の会話は読み済み、全員 Lv23）と `battle-boss` の 1 枚（予告の丸が出ているコマ）を足し、`CHROME` を渡して `npm run shots -- --out out/shots-boss`。撮った絵で確かめること: ザルバの絵と顔、丸がユニットの下にあること、波の警告と見分けられること、上の帯の「ボスの 体力」、配置の札の文、HP バーと旗の位置
- [ ] **Step 8: コミット** — `feat: ステージ 20 と大魔法使いザルバを足す`

### Task 6: ボス戦だけを試遊できるようにし、正典を直す

依頼者はステージ 20 まで進めたセーブを持っていないので、途中のステージから遊べる入口が要る。

**Files:**
- Create: `src/dev/trial.ts`、`src/dev/trial.test.ts`
- Modify: `src/main.ts`、`README.md`（勝ちの条件・動かない AI・`spell`・`?trial`・難易度を測る）、`HANDOVER.md`

**Interfaces:**
- Consumes: `expectedSave(reg, stage, level, seed)`（`src/balance/party.ts`）、`shotStorage(base)`（`src/dev/shot-mode.ts`）
- Produces: `export function trialSave(reg: Registry, search: string): SaveData | null`

- [ ] **Step 1: 失敗するテストを書く** — `?trial=stage20` で、`stage20` より前が全部クリア済み・ガルムが仲間・全員のレベルが `expectedLevel` ± 1 のセーブが返る。`?trial=nashi`・`?trial=`・指定なしは `null`
- [ ] **Step 2: 落ちることを確かめる** — Run: `npx vitest run src/dev/trial.test.ts`　Expected: FAIL
- [ ] **Step 3: 実装する** — シードは 1 で固定。`main.ts` は `trialSave` が返ったらそれを最初のセーブにし、保存先を `shotStorage(window.localStorage)` にする。**本物のセーブには書かない**（試遊の後に普段の URL を開くと、元の続きから遊べる）
- [ ] **Step 4: 本物のセーブに書かないことを、ブラウザで確かめる** — セーブを 1 つ入れて `?trial=stage20` でステージ 20 をクリアし、localStorage の中身が始める前と同じことを見る
- [ ] **Step 5: 正典を直す** — README の各節を今の動きに合わせる。`reach` の説明にある「実質『ボスを倒したら勝ち』になる」は、`boss` を使うよう書き換える
- [ ] **Step 6: 全部を流す** — Run: `npm run test:full && npm run build`、続けて `npm run balance -- --seeds 40 --json out/boss.json`　Expected: PASS。ステージ 1〜15 の結果が `docs/superpowers/specs/2026-12-21-stages-11-15-results.md` と同じ（違ったら、この変更が前のステージに響いている）
- [ ] **Step 7: コミット** — `feat: ?trial でステージを選んで試遊できるようにする` と `docs: ボス戦の決まりを README に足す`

**ここで止まる。** 依頼者に、変えたこと・測った数字・試遊の開き方（`<プレビューの URL>?trial=stage20`）を伝える。プレビューへ出すには `develop` への PR が要るので、その許可を求める。見てもらうこと: 赤い丸をよけられるか、忙しすぎないか、長すぎないか、弾が痛すぎないか。

---

# 第 2 部: ステージ 16〜19 と通し

ボス戦の試遊の感想で直す所があれば、先に直す。

### Task 7: ステージ 16〜19 の地形と敵

**Files:**
- Create: `assets/stages/stage16.json`〜`stage19.json`
- Modify: `assets/stages/stage15.json`（`outro` の「つづく……」の行を消す）、`src/engine/loader.test.ts`（ステージ 20・並び）、`src/engine/registry.test.ts:450`、`src/balance/measure.ts` と `measure.test.ts`

- [ ] **Step 1: テストを直して、落ちることを確かめる** — ステージの数 20、並び `stage1`〜`stage20`。`STAGE_TARGETS` に下の値。「つづく」がどのステージの `outro` にも無いこと、「ゲームクリア」がステージ 20 だけにあること

| | 名前 | `order` | 勝ち | `enemyLevel` | `expectedLevel`（仮） | 帯 `fallen`・`below` | `darkness` |
|---|---|---|---|---|---|---|---|
| 16 | 魔法使いの 野営地 | 160 | `survive` 200 秒 | 17 | 19 | 1.6・52 | 0.6 |
| 17 | 黒い 門 | 170 | `annihilate` | 18 | 20 | 1.7・50 | なし |
| 18 | 魔法陣の 間 | 180 | `survive` 200 秒 | 19 | 21 | 1.8・48 | なし |
| 19 | 塔の 階段 | 190 | `reach` (240, 48) 半径 40 `any` | 20 | 22 | 1.9・46 | 0.5 |

- [ ] **Step 2: 地形を書く**

16: `T` tree・`.` dirt・`E` tent・`F` campfire（`light` 72）

<!-- map:16 -->
```
TTTTTTTTTTTTTTTT
T..............T
T..EE......EE..T
T..EE.F..F.EE..T
T..............T
T..............T
T.EE..EEEE..EE.T
T.EE.FEEEE..EE.T
T..............T
T..............T
T...EE....EE...T
T...EEF..FEE...T
T..............T
T..............T
T.F..........F.T
T..............T
T..............T
T..............T
T..............T
T..............T
T..............T
T..............T
TTTTTTTTTTTTTTTT
```

17: 凡例は `stage9.json` と同じ（`#`・`W`・`Q` wall-top、`w` wall-face、`l`・`m`・`r` 門の扉、`V` 村）

<!-- map:17 -->
```
################
#..............#
#...WWQQQQWW...#
#...wwlmmrww...#
#..............#
#..............#
#.WWWWW..WWWWW.#
#.wwwww..wwwww.#
#..............#
#..............#
WWWWW......WWWWW
wwwww......wwwww
#..............#
#..V...........#
#..............#
#..............#
#..............#
#..............#
#..............#
#..............#
#..............#
#..............#
################
```

18: 凡例はステージ 20 と同じ

<!-- map:18 -->
```
tttttttttttttttt
twwwwwwwwwwwwwwt
t..............t
t..M...M....M..t
t..............t
t....P....P....t
t..............t
t.tttt....tttt.t
t.wwww....wwww.t
t..............t
t....M....M....t
t..............t
t.P..........P.t
t..............t
t..............t
t..............t
t..............t
t..............t
t..............t
t..............t
t..............t
t..............t
tttttttttttttttt
```

19: 凡例はステージ 20 と同じ。`C` に `light` 72

<!-- map:19 -->
```
tttttttttttttttt
t......M.......t
t.C..........C.t
t..............t
t....ttttttttttt
t....wwwwwwwwwwt
t..............t
t.C..........C.t
t..............t
ttttttttttt....t
twwwwwwwwww....t
t..............t
t.C..........C.t
t....ttttttttttt
t....wwwwwwwwwwt
t..............t
t..............t
t.C..........C.t
t..............t
t..............t
t..............t
t..............t
tttttttttttttttt
```

- [ ] **Step 3: 敵と波を書く** — 最初の敵は全部 `guard`・`sightRange` 140。波は 1 体ずつ

| | 最初の敵 | 波の種類（くり返し） | 出る場所（順に回す） | 始まり・間隔・回数 |
|---|---|---|---|---|
| 16 | まじない師 2・ならず者 2 | まじない師 → ならず者 → まじない師 → 盾持ち → ならず者 | (48, 48)・(240, 48)・(432, 48) | 8 秒・3.4 秒・56 回 |
| 17 | 盾持ち 4・ならず者 2 | 盾持ち → ならず者 → 弓兵 → 盾持ち → ならず者 | 門の前 (240, 144) | 10 秒・3 秒・28 回 |
| 18 | ならず者 2・盾持ち 2 | ならず者 → 盾持ち → ならず者 → まじない師 | 魔法陣 5 か所 (112, 112)・(240, 112)・(400, 112)・(176, 336)・(336, 336) | 8 秒・3.4 秒・56 回 |
| 19 | 折り返しごとに ならず者 1・盾持ち 1・弓兵 1（計 9） | ならず者 → 盾持ち → 弓兵 → ならず者 | (240, 48) と (432, 208) | 10 秒・3 秒・28 回 |

  - 17 の盾持ち 4 体は、真ん中の切れ目（y 208〜240）と手前の切れ目（y 336）に 2 体ずつ並べて壁にする
  - 村は 17 だけ（11〜14 と合わせて 5 つ）。`v1`、列 3・行 13、村人 `npc06`、効果は `{ "type": "stat", "stat": "resist", "amount": 1 }`、文は「{visitor}の 魔法防御が 1 上がった！」。会話は「塔の 魔法は 手ごわいぞ。\nこの お守りを 持って いきなさい。」→ 訪れた仲間「ありがとうございます。」

- [ ] **Step 4: 会話を書く（下書き）**

| | 始まり | 終わり |
|---|---|---|
| 16 | ミスト「まじない師が たくさん います。\n魔法に 強い 人を 前へ。」 | ガルム「この先が 塔の 門だ。」 |
| 17 | ガルム「黒い 門だ。\n盾の 壁を くずさないと 通れんぞ。」 | ロラン「門が 開いた！ 中へ 入ろう。」 |
| 18 | ミスト「床の 魔法陣から\n敵が 出て きます！」 | ミスト「魔法陣が 消えました。\n上へ 行きましょう。」 |
| 19 | ガウ「くるくる 登るのか。\n目が 回りそうだ。」 | イネス「この 扉の 向こうに\nザルバが いるわ。」 |

- [ ] **Step 5: 通す** — Run: `npm test && npm run build`　Expected: PASS
- [ ] **Step 6: コミット** — `feat: ステージ 16〜19 の地形・敵・会話を足す`

### Task 8: マップの形を見てもらう

- [ ] **Step 1:** 16〜20 の 5 枚を、ゲームの描画で撮る（`?trial=<ステージ>` の配置の画面）。16・19 は暗い膜の見え方も入る
- [ ] **Step 2:** 5 枚を 1 つの Artifact のページにまとめ（画像は data URI）、名前・勝ちの条件・見どころを 1 行ずつ添えて見せる

**ここで止まる。** 依頼者の返事を待つ。直しがあれば直してから Task 9 へ。

### Task 9: 難しさを測って合わせる

**Files:**
- Modify: `assets/stages/stage16.json`〜`stage20.json`、`assets/enemies/boss01.json`、必要なら `assets/growth.json`
- Create: `docs/superpowers/specs/<その日の日付>-stages-16-20-results.md`

- [ ] **Step 1: 前から 1 つずつ合わせる** — Run: `npm run balance -- --stages stage16 --seeds 40`（17・18・19・20 も同じ）
  - 帯は Task 7 の表と、勝率 60% 以上・クリア 90〜300 秒・敵なし 5% 以下（ほかが全部帯の中なら 6% まで）
  - 工程 1 で分かったこと: 最初の敵を減らすと倒れる仲間が大きく減る。1 体ずつの波を短い間隔で出すと敵なしが減る。`enemyLevel` を上げるだけだと倒れる仲間が増える
- [ ] **Step 2: 通しで想定レベルを決める** — Run: `npm run balance -- --no-stages --through --json out/stages-16-20.json`。着いたときの平均レベルを切り捨てて `expectedLevel` にし、変わったら Step 1 へ戻る。11〜20 の負けの中央値は 4 回以下
- [ ] **Step 3: レベルの上限を見直す** — ステージ 20 をクリアしたときの一番高い仲間のレベルに、10 以上の余裕があれば 60 のまま。無ければ 10 刻みで上げ、`BAR_MAX` を確かめる
- [ ] **Step 4: 盾役を見る** — 想定レベルのボルグとガンツが全部の敵から 1 ダメージしか受けないステージがあれば、まじない師を足すか `enemyLevel` を上げる
- [ ] **Step 5: `parTimes` を決める** — 17・19・20 はクリアの中央値の 0.95・1.08・1.3 倍。17 の金が最後の波より前になるなら中央値。16・18 は 90・110・130
- [ ] **Step 6: 結果を書く** — 工程 1 の結果と同じ表に、出発点から変えた値を添える
- [ ] **Step 7: 確かめてコミット** — Run: `npm run test:full && npm run build`　Expected: PASS。`feat: ステージ 16〜20 の難しさを測って合わせる`

### Task 10: 正典と引き継ぎ

**Files:**
- Modify: `README.md`・`HANDOVER.md`・`tools/shots-scenario.ts`
- Create: `docs/superpowers/ledgers/2026-12-22-boss-and-stages-16-20.md`

- [ ] **Step 1:** README のステージの本数・`enemyLevel` の例・測定の帯の説明を今の状態に直す
- [ ] **Step 2:** ステージ選択の一覧が 20 本でも最後まで送れて、20 を選べることをブラウザで確かめ、撮影の台本に 1 枚足す
- [ ] **Step 3:** ステージ 20 を実際にクリアし、終わりの会話 → 結果 → ステージ選択まで進むことをブラウザで確かめる（最後のステージなので次が無い）
- [ ] **Step 4:** `git diff origin/develop` を全部読み、最終レビューを 1 回受ける。Minor も直す（絵が変わるものは除く）
- [ ] **Step 5:** 台帳を写し、HANDOVER の進捗を直してコミット — `docs: 工程 3 の台帳と引き継ぎを書く`

**ここで止まる。** 依頼者に、保留した点の一覧と測った数字を伝え、`develop` への PR の許可を求める。本番（`main`）へ出すのは、依頼者がプレビューで通しで遊んだ後。
