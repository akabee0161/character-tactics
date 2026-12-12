# 回復専門の仲間（バランスの作り直し 工程 3）実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ステージ 2 で加わる回復専門の仲間 `ally16` を足し、その数字と経験値の倍率 `xpRate` を測って決める。1 戦の長さ（180〜300 秒）と時間切れ 0 を崩さない。

**Architecture:** 攻撃の種別に `heal` を足し、`heal` のユニットは敵と交戦せず、攻撃の間隔ごとに射程内で一番弱っている味方を回復する。技「手当て」は範囲内の味方全員を回復する。ユニットの定義に `xpRate`（省略時 1）を足し、戦闘中の経験値（`awardXp`）とクリアの報酬（`applyStageClear`）に掛ける。経験値は整数のまま保ち、端数は戦闘の間だけ持ち越す。仲間の上限（`MAX_MEMBERS` 15 人）と出撃・仲間一覧の枠は変えず、オルト（ally13）をゲームから外して入れ替える（依頼者の決定）。数字は「仮の値 → `npm run balance` → 決めた値」で決める。

**Tech Stack:** TypeScript / Vitest / vite-node（`npm run balance`）/ Node のスクリプト（`tools/gen-placeholder-sprites.mjs`）

**Spec:** `docs/superpowers/specs/2026-12-12-balance-overhaul-design.md`（「回復専門の仲間」「調整で動かしてよいもの」「工程」）。工程 2 の結果 `docs/superpowers/specs/2026-12-12-hp-scale-results.md`（7 節・9 節: 技の量の攻撃力の分に倍率を掛けていない件）。

**ブランチ:** `feat/healer-ally`（PR #89 `feat/hp-scale` が未マージのため、`feat/hp-scale` から切った）。着手前に `git branch --show-current` で `feat/healer-ally` であることを確かめる。PR #89 がマージされていたら `develop` を取り込んでから進める。別セッションが共有のチェックアウトのブランチを替えていたら worktree を使う。

## Global Constraints

- ダメージの式（`computeDamage` の引き算）・既存の仲間と敵の攻撃力・守備は変えない。`hpScale`（85.5）・`BATTLE_TIME_LIMIT`（900 秒）・地形も変えない
- ミストの「おまじない」の技の中身・再使用の時間・範囲・経験値の入り方は変えない。ミストの `xpRate` は 1（JSON に書かない）
- 敵の値・`enemyLevel`・`expectedLevel`・`xpPerLevel` など経験値の数字・既存の仲間の加わるレベル・敵の配置は動かさない（工程 4 の範囲）
- 回復専門の仲間の ID は `ally16`。ステージ 2 の `joins` に、ボルグ（ally05）の後の 2 人目として加える
- オルト（ally13）をゲームから外す（依頼者の決定 2026-12-12）。仲間の上限 `MAX_MEMBERS`（15）と出撃・仲間一覧の枠は変えない。オルトの元の絵（`pixel-asset-forge/` の部品・`illust-asset-forge/characters/ally13/`）は残す（下の「決めたこと」）
- 名前・加わる会話・戦闘のセリフは仮（下の「決めたこと」の文）。依頼者が後で直す
- 絵は仮（`tools/gen-placeholder-sprites.mjs`）。ドット絵・顔の本番の絵は作らない
- 回復専門の仲間の数字と `xpRate` は測ってから決める。計画にも途中のコミットにも決め打ちの数字を書かない（仮の値は下の「決めたこと」の決まりから出す）
- 見るのは「クリア(秒)」（帯 180〜300）と「時間切れ(%)」（0）。勝率・想定−2 の帯は外れていてよい（想定レベルの表が仮のため）
- 経験値はセーブにも場のユニットにも整数で持つ（`save.ts` の検証と README「成長の調整」の決まり）
- `npm test` の時間を大きく延ばさない（設計の「失敗とみなすこと」）
- ゲーム内の表示の文字は漢字仮名交じり（常用漢字中心、ルビなし）。低学年でも読める語にする
- コミットは Conventional Commits ＋ 日本語（漢字仮名交じり）。push と PR は依頼者が指示したときだけ。PR の説明は `.github/pull_request_template.md` の 5 項目
- `docs/superpowers/` の既存のログは遡って直さない。正典は README.md・CLAUDE.md

## Review Focus

1. 射程内の味方が全員 HP 満タンのとき — 通常の回復は出ず、`heal` のイベントも出ない（経験値が入らない）。倒れた味方（`retired`・HP 0）は回復しない（Task 3 のテスト）
2. 回復専門の仲間の目の前に敵がいるとき — 敵と交戦しない（`engage` のイベントを出さず、`engagedWith` は null のまま）。敵からは狙われる（Task 3 のテスト）
3. `xpRate` が 1 未満で、1 ずつの経験値を何度も受けるとき — 端数が捨てられずに積み上がる（倍率 0.5 で 1 を 2 回 → 1 入る）。クリアの後のセーブの経験値は整数（Task 2 のテスト）
4. 村の一度きりの経験値のごほうび — `xpRate` が掛かる（村は `awardXp` を通る。Task 2 のテスト）
5. オルトを仲間にした古いセーブ — 読み込むとオルトは `members`・`sortie`・`units` から消え、ほかの仲間の進行・クリア記録は残る（Task 5 のテスト）

---

## 決めたこと（私の判断。理由つき）

- **技の量の攻撃力の分にも倍率を掛ける（依頼者が決めた 2026-12-12）**: `skillAmount` を `基本量 + round(攻撃力 × hpScale)` にする。工程 2 は基本量だけに倍率を掛けたため、技の効き目が最大 HP に対して下がった（おまじないをロランに当てると Lv1 で 40% → 24%）。設計の「おまじないの効き方は今のまま残す」に戻すため。ダメージの技も同じ式で、工程 2 の前の効き目に戻る。`skills.json` の基本量は変えない（README の掛け直しの決まりはそのまま）。通常の攻撃（攻撃力 − 守備）には掛けない
- **通常の回復の量は攻撃の時点の攻撃力**（`attackPower(u, time)`。倍率は掛けない）。通常の攻撃のダメージに倍率を掛けていないのと合わせ、1 回の回復が敵の 1 回の攻撃と同じ桁になる（設計の「少し回復する」）。守備・魔法防御は引かない
- **通常の回復の相手**: 射程内（`range`）の生きている味方（自分を含む）のうち、HP が減っていて、HP の割合が一番低い者。同じ割合なら `state.units` の先の者。減っている者がいなければ回復せず、攻撃の待ち（`attackCooldown`）も使わない（待ちは 0 以下のまま、次の tick にまた探す）。敵が近くにいるときの間隔の倍化（`effectiveInterval`）は、弓・魔法と同じく掛かる
- **通常の回復は振りかぶりを待たずに出す**（`attack` のイベントと同じ tick に `heal` のイベント）。仮の絵で、モーションに合わせる値打ちが小さいため
- **`heal` のユニットは敵と交戦しない**（`updateEngagements` で飛ばす）。そのため移動を止めず、ボットは味方に付いて歩かせられる。自動の詰め寄り（`canAutoClose`）は近接だけなので変えない
- **技「手当て」**: ID `teate`、表示名「手当て」、説明「近くの 仲間 全員の HPを {heal} 回復」。範囲（`range`）内の生きている味方全員（自分を含む）を `skillAmount(reg, 'teate', 'heal', …, self.power)` だけ回復する。HP が減っている者が範囲に 1 人もいなければ出さない（`null` を返し、使用回数を消費しない。ボットも人も空振りしない）
- **`xpRate`**: ユニットの定義に足す（0 より大きく 1 以下、省略時 1。敵の定義には書かない）。戦闘中は `Unit.xpCarry`（端数。セーブしない）を持ち、入る量を `floor(量 × xpRate + xpCarry)`、残りを `xpCarry` に戻す。クリアの報酬は `floor(clearXp × xpRate)`（端数は捨てる。1 ステージで 1 未満）。`xpRate` が 1 のユニットは今と同じ値になる
- **仮の値**（Task 5 で入れ、Task 8 で測って決める）:
  - 能力・伸び・射程・攻撃の間隔・速さは、ミスト（`assets/units/mist.json`）の値を写す（今いる回復の役の値から始めるため）
  - 技「手当て」の倍率 1 の基本量 = おまじないの倍率 1 の基本量（`hp-scale.test.ts` の `BASE_AT_HP_SCALE_1`）の半分を切り捨てた値。`skills.json` の `heal` は `round(その値 × hpScale)`。範囲 = はげますの `range`。再使用の時間 = おまじないの `cooldown` の 2 倍（全員に効くため）
  - `xpRate` は 0.5
  - 加わるレベルは、ステージ 2 のボルグ（ally05）の `level` と同じ
- **オルト（ally13）の外し方**: ゲームの側（`assets/units/ally13.json`・ステージ 7 の `joins` の ally13 の項・`assets/lines/allies.json` の 4 行・`assets/images/ally13-*.png` の 3 枚・`sprites.json` の `sheets/ally13.png` の行・仮の絵の生成器の `CHARS` の ally13）を消す。オルトの元の絵（`pixel-asset-forge/compose/ally13.json`・`checks/ally13.json`・`assets/part/*/ally13`・`assets/unit/ally13`・`palette/uses/unit.json` のオルトの色・`illust-asset-forge/characters/ally13/`）は残す（依頼者の確認待ち。下の「依頼者に確かめること」）。ステージ 7 の加入は ピコ（ally11）だけになる。古いセーブのオルトは、読み込み（`reconcile`）が知らない ID として捨てるので、`SAVE_VERSION` は上げない。ID `ally13` は空き番のままにし、ほかの仲間に使い回さない（セーブに残った古いオルトの進行を別の仲間が引き継がないため）
- **仮の顔**: 生成器に `--face` を足す。`--face ally16` で `ally16-face.png`（256px）と `ally16-face-small.png`（128px）を書く（透明の地に、ユニットの色の丸）。同じ名前の PNG がすでにあれば書かずに 1 で終わる（本番の顔を上書きしないため）
- **ボットの回復専門の仲間**: 敵へ向かわせず、HP の割合が一番低い生きている味方（自分を除く）の位置へ向かわせる（減っている者がいなければ一番近い味方）。ほかに生きている味方がいなければ、今の決め方（最寄りの敵 → ゴール）に任せる。動かし方を味方の近くにいさせる形にするのは、設計の「敵へ詰めさせると倒れる」のため
- **仮の名前と文**（依頼者が後で直す）:
  - `name`: 「ニナ」、`role`: 「回復」、`color`: `#8ad0a0`、クラスアイコン `role-kaifuku.png`（生成器の杖の形）
  - 加わる会話（ステージ 2 の `joins`）: `{ "speaker": "ally16", "text": "けがを している 人は いない？\nわたしが 手当てを するよ。" }`、`{ "speaker": "roran", "text": "助かるよ。よろしく、{ally16}！" }`、`{ "text": "{ally16}が 仲間に 加わった！" }`
  - セリフ（`assets/lines/allies.json`）: `skill:ally16`「みんな、\nもう少し がんばって！」、`levelup:ally16`「手当てが 上手に なってきた！」、`pinch:ally16`「わたしも 危ない……\nだれか 来て！」、`retire:ally16`「ごめんね……\nもう 手当てが できない」
  - カード: 種別の名前「回復」、攻撃力の名前「回復力」、種別の説明「敵は 攻撃しない。近くで 一番 弱っている 仲間を 回復する」

---

### Task 1: 技の量の攻撃力の分に倍率を掛け、基準を測る

**Files:**
- Modify: `src/core/skills.ts`（`skillAmount`）
- Modify: `src/core/skill-summary.ts`（`skillSummary`）・`src/ui/stat-card.ts:65`
- Test: `src/core/skills.test.ts`・`src/core/skill-summary.test.ts`
- Create: `docs/superpowers/specs/<実施日>-healer-ally-results.md`（形は `2026-12-12-hp-scale-results.md` にならう）

**Interfaces:**
- Produces:
  - `skillAmount(reg, skillId, key: 'damage' | 'heal', fallback, power): number` — 引数は変えず、`skillParam(...) + Math.round(power * reg.growth.hpScale)` を返す
  - `skillSummary(skill: SkillDef, power = 0, hpScale = 1): string` — `{damage}`・`{heal}` を `基本量 + Math.round(power * hpScale)` にする

- [ ] **Step 1: 失敗するテストを書く**

`src/core/skills.test.ts` の `skillAmount` のテスト（556〜557 行）を次に替える:

```ts
it('技の量は 基本量 + round(攻撃力 × hpScale)', () => {
  const reg = testRegistry();
  const s = reg.growth.hpScale;
  expect(skillAmount(reg, 'tatakiwari', 'damage', 0, 10)).toBe(skillParam(reg, 'tatakiwari', 'damage', 0) + Math.round(10 * s));
  expect(skillAmount(reg, 'omajinai', 'heal', 0, 5)).toBe(skillParam(reg, 'omajinai', 'heal', 0) + Math.round(5 * s));
  expect(skillAmount(reg, 'omajinai', 'heal', 0, 0)).toBe(skillParam(reg, 'omajinai', 'heal', 0));
});

it('おまじないの最大 HP に対する割合は倍率 1 のときと同じ（Lv1 のミストが Lv1 のロランに当てる）', () => {
  const reg = testRegistry();
  const one = { ...reg, growth: { ...reg.growth, hpScale: 1 } };
  const mist = reg.units.get('mist')!;
  const roran = reg.units.get('roran')!;
  const ratio = (r: typeof reg, base: number) =>
    (base + Math.round(statsForLevel(mist, 1, r.growth.hpScale).power * r.growth.hpScale)) / statsForLevel(roran, 1, r.growth.hpScale).maxHp;
  // 倍率 1 の基本量は hp-scale.test.ts の BASE_AT_HP_SCALE_1 の omajinai
  expect(ratio(reg, skillParam(reg, 'omajinai', 'heal', 0))).toBeCloseTo(ratio(one, 7), 1);
});
```

`src/core/skill-summary.test.ts` に足す:

```ts
it('{heal}・{damage} は 基本量 + round(power × hpScale)', () => {
  expect(skillSummary(omajinai, 7, 2)).toBe('HPを 26 回復（200）');
});
```

（`omajinai` はこのファイルの既存の写し。`heal: 12` なので 12 + 14 = 26。既存の `skillSummary(omajinai, 7)` は `hpScale` 省略で 19 のまま）

- [ ] **Step 2: 失敗を確かめる**

Run: `npx vitest run src/core/skills.test.ts src/core/skill-summary.test.ts`
Expected: FAIL（攻撃力に倍率が掛かっていない）

- [ ] **Step 3: 実装する**

- `skillAmount` と `skillSummary` を Interfaces の形にする。冒頭のコメントも式に合わせる
- `stat-card.ts:65` は `skillSummary(skill, power, reg.growth.hpScale)` を渡す（`reg` が届いていなければ、呼び出し元から `hpScale` を渡す）

- [ ] **Step 4: テストと型チェック**

Run: `npx tsc --noEmit && npm test`
Expected: 型エラー 0、全件 PASS。実アセットの技の量に頼るテストが落ちたら、意図を変えずに式（`skillAmount`）で期待値を作る形に直す

- [ ] **Step 5: README を直す**

「コードが要るもの」の「新しいスキル」の「実際の量は「基本量 + 使ったユニットの攻撃力（魔力）」」を「基本量 + round(使ったユニットの攻撃力（魔力）× `hpScale`)」に直す（カードの数も同じ式）。

- [ ] **Step 6: コミット**

```bash
git add src README.md
git commit -m "fix: 技の量の攻撃力の分にも最大 HP の倍率を掛け、技の効き目を倍率 1 のときに戻す"
```

- [ ] **Step 7: 基準を測る（回復専門の仲間がいない状態）**

Run: `npm run balance -- --json /tmp/healer-base.json`（全ステージ・40 シード）
Expected: 表が出る。結果の文書の「1. 基準（回復専門の仲間なし）」に表を写す。工程 2 の 3 節の表とのクリア(秒)の違いも書く（技の効き目を戻したため短くなる見込み）。時間切れがあれば、ステージと割合を書く

`hpScale` はこの工程では動かさない。帯（180〜300）に入るステージが工程 2 より減っても、数を結果の文書に書いて進む（最後にまとめて依頼者に報告する）。

---

### Task 2: 経験値の倍率 `xpRate`

**Files:**
- Modify: `src/engine/schema.ts`（`UnitDef`・`readUnitFields` または `validateUnitDef`）
- Modify: `src/core/types.ts`（`Unit.xpCarry`）・`src/core/state.ts`（`makeUnit`）
- Modify: `src/core/growth.ts`（`awardXp`）・`src/ui/flow.ts`（`applyStageClear`）
- Test: `src/engine/schema.test.ts`・`src/core/growth.test.ts`・`src/core/events.test.ts`・`src/ui/flow.test.ts`

**Interfaces:**
- Produces:
  - `UnitDef.xpRate?: number`（0 より大きく 1 以下。省略時は読み込みで 1 を入れずに省く。読むときは `def.xpRate ?? 1`）
  - `xpRateOf(reg: Registry, defId: string): number`（`src/core/growth.ts`。仲間の定義の `xpRate`、無ければ 1。敵は 1）
  - `Unit.xpCarry: number`（端数。`makeUnit` で 0）
  - `awardXp(state, unit, amount)` — 引数は変えず、中で倍率を掛ける。`amount` は倍率を掛ける前の量

- [ ] **Step 1: 失敗するテストを書く**

`src/engine/schema.test.ts`:
- `xpRate: 0.5` → ok、`value.xpRate === 0.5`
- `xpRate` なし → ok、`value.xpRate === undefined`
- `xpRate: 0` と `xpRate: 1.5` → エラー（`path` が `xpRate`）

`src/core/growth.test.ts`（場のユニットの定義の `xpRate` を差し替えた登録簿で）:

```ts
it('xpRate 0.5 なら 1 ずつ 2 回で 1 入る（端数を捨てない）', () => {
  // ally の定義を { ...def, xpRate: 0.5 } にした登録簿で場を作り、awardXp(state, u, 1) を 2 回
  // 1 回目の後 u.xp === 0・u.xpCarry === 0.5、2 回目の後 u.xp === 1・u.xpCarry === 0
});

it('xpRate を書かない仲間は今と同じ量が入る', () => {
  // ロランに awardXp(state, u, 3) → u.xp が 3 増える（レベルが上がらない量で）
});

it('awardXpForEvents の heal の経験値にも xpRate が掛かる', () => {
  // xpRate 0.5 の仲間を sourceUid にした heal のイベントを 2 tick 分流すと、healXp × 2 × 0.5 が入る
});
```

`src/core/events.test.ts`: 村の `xp` の効果（`amount: 10`）を `xpRate: 0.5` の仲間が受けると、経験値が 5 増える。

`src/ui/flow.test.ts`: `xpRate: 0.5` の仲間がクリアすると、`applyStageClear` の `after` が `applyXp(base, floor(clearXp × 0.5), growth)` と同じで、`after.xp` が整数。

- [ ] **Step 2: 失敗を確かめる**

Run: `npx vitest run src/engine/schema.test.ts src/core/growth.test.ts src/core/events.test.ts src/ui/flow.test.ts`
Expected: FAIL

- [ ] **Step 3: 実装する**

- `UnitDef` に `xpRate?` を足す（コメント「入る経験値に掛ける倍率。0 より大きく 1 以下、省略時 1。レベルを上がりにくくする仲間に使う」）。`validateUnitDef`（仲間の定義だけ）で読む。敵の定義に書いたらエラーにするかは、`flying` など既存の任意の項目の扱いにそろえる
- `awardXp` の先頭で `const gained = Math.floor(amount * rate + unit.xpCarry + 1e-9)`、`unit.xpCarry = amount * rate + unit.xpCarry - gained`。`gained` が 0 なら、レベルの計算をせずに戻る（`amount <= 0` の早期 return は今のまま）
- `applyStageClear` は `applyXp(base, Math.floor(reg.growth.clearXp * xpRateOf(reg, u.defId) + 1e-9), reg.growth)`

- [ ] **Step 4: テストと型チェック**

Run: `npx tsc --noEmit && npm test`
Expected: 型エラー 0、全件 PASS

- [ ] **Step 5: README を直す**

「味方・同行 NPC」の項に「`xpRate`（任意。0 より大きく 1 以下、省略時 1）は、その仲間に入る経験値の倍率。戦闘中の経験値（命中・回復・撃破・村のごほうび）とクリアの報酬に掛ける。戦闘中の端数はその戦闘の間だけ持ち越し、クリアの報酬の端数は捨てる（経験値は整数で持つ）」を足す。「帯に入れるために動かしてよいのは」の行に `xpRate` を足す。

- [ ] **Step 6: コミット**

```bash
git add src README.md
git commit -m "feat: 仲間ごとの経験値の倍率 xpRate を足す（省略時 1 で挙動は変えない）"
```

---

### Task 3: 攻撃の種別 `heal`（通常の攻撃の代わりに回復する）

**Files:**
- Modify: `src/engine/schema.ts`（`AttackKind`・`ATTACK_KINDS`）
- Modify: `src/core/sim.ts`（`updateEngagements`・`resolveAttacks`）
- Modify: `src/ui/stat-card.ts`（`statLabel`・`KIND_LABEL`・`KIND_COLOR`・`KIND_NOTE`・`noteOf`）
- Modify: 型エラーになる所（`Record<AttackKind, …>` など。`npx tsc --noEmit` で探す）
- Test: `src/core/sim-combat.test.ts`（または `sim.test.ts` の近い describe）・`src/ui/stat-card.test.ts`

**Interfaces:**
- Consumes: `attackPower(u, time)`・`effectiveInterval`・`hasThreatWithinMelee`（`sim.ts`・`combat.ts`）
- Produces:
  - `AttackKind = 'melee' | 'bow' | 'magic' | 'heal'`
  - `healTarget(state: BattleState, self: Unit): Unit | null`（`src/core/sim.ts`。「決めたこと」の相手の選び方）

- [ ] **Step 1: 失敗するテストを書く**

`heal` のユニットを置ける小さな場（既存の `sim-combat.test.ts` の作り方。定義は `{ ...mist, attack: 'heal' }`）で:

```ts
it('heal のユニットは攻撃の間隔ごとに、射程内で HP の割合が一番低い味方を攻撃力だけ回復する', () => {
  // 味方 A（HP 50%）・B（HP 30%）を射程内、C（HP 10%）を射程の外に置く
  // 攻撃の間隔ぶん step すると B だけが attackPower だけ増え、heal のイベントが 1 つ（sourceUid が回復役）
});

it('射程内の味方が全員満タンなら回復せず、heal のイベントも出さない。待ちも使わない', () => {
  // 全員満タンで数 tick → heal のイベントなし。その後 A の HP を減らすと、次の tick で回復する
});

it('倒れた味方は回復しない', () => {
  // retired・HP 0 の味方だけが射程内 → 回復しない
});

it('heal のユニットは目の前の敵と交戦しない（engage を出さず engagedWith は null）。敵は回復役を狙える', () => {
  // 回復役の隣に敵を置いて数 tick → 回復役の engagedWith === null、engage のイベントに回復役の uid が無い
  // 敵の engagedWith は回復役の uid
});
```

`src/ui/stat-card.test.ts`: `statLabel('power', 'heal') === '回復力'`、`KIND_LABEL.heal === '回復'`。

- [ ] **Step 2: 失敗を確かめる**

Run: `npx vitest run src/core/sim-combat.test.ts src/ui/stat-card.test.ts`
Expected: FAIL（`heal` が種別に無い）

- [ ] **Step 3: 実装する**

- `ATTACK_KINDS` に `'heal'` を足す
- `updateEngagements` の成立の所で `u.attack === 'heal'` を飛ばす
- `resolveAttacks` で、`u.attack === 'heal'` のユニットは交戦の分岐に入る前に別の処理をする: `attackCooldown > 0` なら何もしない。`healTarget` が null なら何もしない（待ちを使わない）。相手がいれば `attackCooldown = effectiveInterval(...)`、`attack` のイベント（`targetPos` は相手の位置）、相手の HP を `min(maxHp, hp + attackPower(u, state.time))`、増えた量で `heal` のイベント（`omajinai` と同じ形）。絆の支援（`bondSupport`）は出さない
- `stat-card.ts` の 4 つの表に `heal` を足す（文は「決めたこと」のカードの文。色は既存の 3 つと見分けがつく緑）。`noteOf` の `ignoresGuard` の分岐は `heal` では使わない
- 飛翔体（`projectiles.ts` の `Projectile.kind`・`PROJECTILE_SPEED`）は `heal` を通らないので、型エラーが出たら `Exclude<AttackKind, 'melee' | 'heal'>` にする

- [ ] **Step 4: テストと型チェック**

Run: `npx tsc --noEmit && npm test`
Expected: 型エラー 0、全件 PASS

- [ ] **Step 5: README を直す**

「攻撃の種別」の項に「`heal` は敵を攻撃せず、敵と交戦しない。攻撃の間隔ごとに、射程内で HP の割合が一番低い味方（自分を含む。減っている者だけ）を、攻撃の時点の攻撃力だけ回復する（倍率は掛けない。減っている者がいなければ待ちを使わない）。回復の経験値（`healXp`）が入る」を足す。

- [ ] **Step 6: コミット**

```bash
git add src README.md
git commit -m "feat: 攻撃の代わりに味方を回復する攻撃の種別 heal を足す"
```

---

### Task 4: 技「手当て」（範囲内の味方全員を回復）

**Files:**
- Modify: `src/core/skills.ts`（`SKILL_EFFECTS.teate`・ふぉーるばっくの定数）
- Modify: `assets/skills.json`（`teate`）
- Modify: `src/render/skill-fx.ts`（`SKILL_FX`・`SKILL_FX_DURATION`）
- Modify: `src/render/effects.test.ts:222-225`（11 個 → 12 個）
- Modify: `src/core/hp-scale.test.ts`（`BASE_AT_HP_SCALE_1` に `teate`）
- Test: `src/core/skills.test.ts`

**Interfaces:**
- Consumes: `skillAmount`（Task 1）
- Produces: 技 ID `teate`（params: `heal`・`range`・`cooldown`）

- [ ] **Step 1: 失敗するテストを書く**

`src/core/skills.test.ts`:

```ts
it('手当ては範囲内の生きている味方全員（自分を含む）を skillAmount だけ回復し、最大 HP を超えない', () => {
  // 範囲内に HP の減った味方 2 人と自分、範囲の外に 1 人。useSkill → 範囲内の 3 人だけ増え、heal のイベントが増えた人数分
});

it('範囲内に HP の減った味方がいなければ出ない（false を返し、再使用の待ちも始まらない）', () => {
  // 全員満タン → useSkill が false、skillCooldownUntil が 0 のまま
});
```

`src/core/hp-scale.test.ts` の `BASE_AT_HP_SCALE_1` に `['teate', 'heal', <倍率 1 の基本量>]` を足す（値は「決めたこと」の仮の値の決まり）。

- [ ] **Step 2: 失敗を確かめる**

Run: `npx vitest run src/core/skills.test.ts src/core/hp-scale.test.ts src/render/effects.test.ts`
Expected: FAIL（`teate` が無い）

- [ ] **Step 3: 実装する**

- `skills.json` に `{ "id": "teate", "label": "手当て", "summary": "近くの 仲間 全員の HPを {heal} 回復", "params": { "heal": …, "range": …, "cooldown": … } }`（値は「決めたこと」の仮の値の決まりで出す）
- `SKILL_EFFECTS.teate`: 範囲内の生きている味方（`playerUnits` で `hp > 0`）のうち HP が減っている者がいなければ `null`。いれば全員を回復し、増えた者ごとに `heal` のイベントと `out.affected`
- `SKILL_FX.teate`: おまじないの描き方（`FX_OMAJINAI`）を範囲の全員に出す形でよい。`SKILL_FX_DURATION.teate` はおまじないと同じ
- `effects.test.ts` の数を 12 に、README「新しいスキル」の「11 個すべて必要」を「12 個」にし、技の一覧に「手当て（範囲の味方全員を回復）」を足す

- [ ] **Step 4: テストと型チェック**

Run: `npx tsc --noEmit && npm test`
Expected: 型エラー 0、全件 PASS

- [ ] **Step 5: コミット**

```bash
git add src assets/skills.json README.md
git commit -m "feat: 範囲の味方全員を回復する技「手当て」を足す"
```

---

### Task 5: オルト（ally13）を外し、回復専門の仲間 ally16 を足してステージ 2 で加える

オルトを外すだけだと仲間が 14 人になり、「仲間は MAX_MEMBERS 人」のテストが ally16 を足すまで落ちる。そのため、外すのと足すのを 1 つの Task にする。

**Files:**
- Delete: `assets/units/ally13.json`・`assets/images/ally13-map.png`・`ally13-face.png`・`ally13-face-small.png`
- Modify: `assets/stages/stage7.json`（`joins` から ally13 の項を消す）
- Modify: `sprites.json`（`"sheets/ally13.png"` の行を消す）
- Create: `assets/units/ally16.json`
- Modify: `assets/stages/stage2.json`（`joins` に 2 人目）
- Modify: `assets/lines/allies.json`（ally13 の 4 行を消し、ally16 の 4 行を足す）
- Modify: `tools/gen-placeholder-sprites.mjs`（`CHARS` の ally13 を消し ally16 を足す、`ROLES` に `role-kaifuku`、`--face`）
- Create: `assets/images/ally16-map.png`・`ally16-face.png`・`ally16-face-small.png`・`role-kaifuku.png`（生成器で書く）
- Modify: `src/engine/registry.test.ts:488,496-498`・`src/core/sortie.test.ts`・`src/core/state.test.ts:448-484`・`src/ui/overlay.test.ts:51`（ally13 を使うテスト）
- Test: `src/core/state.test.ts`（ステージ 2 の加入）・`src/save/save.test.ts`（オルトの入った古いセーブ）
- Modify: `README.md`（「仮の絵の作り直し」）

**Interfaces:**
- Consumes: Task 2 の `xpRate`、Task 3 の `attack: "heal"`、Task 4 の `teate`
- Produces: 仲間 `ally16`。`ally13` はゲームの登録簿から消える

- [ ] **Step 1: 失敗するテストを書く**

`src/core/state.test.ts`:

```ts
it('ステージ 2 を始めると ally05 と ally16 が加わり、ally16 は heal・手当て・xpRate < 1', () => {
  const reg = testRegistry();
  const stage = reg.stages.find((s) => s.id === 'stage2')!;
  // ステージ 1 クリア後のセーブ（members はステージ 1 までの仲間）で createBattleState
  // joined に 'ally05' と 'ally16' がこの順で入る。場の ally16 は attack === 'heal'、skillId === 'teate'
  // reg.units.get('ally16')!.xpRate は 0 より大きく 1 未満
  // ally16 のレベルはステージ 2 の joins の ally05 の level と同じ
});

it('オルト（ally13）は仲間にいない。ステージ 7 の加入は ally11 だけ', () => {
  const reg = testRegistry();
  expect(reg.units.has('ally13')).toBe(false);
  expect(reg.stages.find((s) => s.id === 'stage7')!.joins.map((j) => j.unitId)).toEqual(['ally11']);
});
```

`src/save/save.test.ts`:

```ts
it('オルト（ally13）の入った古いセーブを読むと、オルトだけが消え、ほかの進行は残る', () => {
  // raw の units に ally13: { level: 9, xp: 3 } とロランの進行、members・sortie に 'ally13' と 'roran'、clearedStageIds に stage1〜7
  // loadSave の結果: units に ally13 が無い、members・sortie は ['roran']、ロランの進行と clearedStageIds はそのまま
});
```

ally13 を使う既存のテストを直す（意図は変えない）:
- `registry.test.ts:488` の加入の一覧から `['stage7', 'ally13']` を消し、`['stage2', 'ally16']` を足す（一覧の並びの決まりに合わせる）。`496-498` の「ally09・ally13 は守備を無視し」は ally09 だけにする
- `sortie.test.ts`・`state.test.ts`・`overlay.test.ts` の `M9`（ステージ 9 の前までの仲間の並び）などの手で書いた仲間の一覧から ally13 を消す。8 人を超える候補が要るテストは、消した分を ally16 で埋め、期待する並び（`sortieCandidates` の並び: roster → 加わった順 → 開始時の加入）を ally16 がステージ 2 で加わることに合わせて直す。`state.test.ts:484` の `membersBefore.has('ally13')` は、ステージ 8 の前に加わる別の仲間（ally11）で同じことを確かめる

- [ ] **Step 2: 失敗を確かめる**

Run: `npx vitest run src/core/state.test.ts src/save/save.test.ts src/engine/registry.test.ts src/core/sortie.test.ts src/ui/overlay.test.ts`
Expected: FAIL（ally16 が無い、ally13 がいる）

- [ ] **Step 3: オルトを外す**

「決めたこと」の「オルト（ally13）の外し方」のゲームの側を消す（`git rm` で PNG と JSON）。`pixel-asset-forge/` と `illust-asset-forge/` のオルトの元の絵は触らない。

`sprites.json` の行を消した後、forge の書き出しでオルトのシートが `assets/images/` に戻ってこないことと、forge のテストが通ることを確かめる:

Run: `cd pixel-asset-forge && .venv/bin/python -m pytest -q && cd ..`
Expected: PASS（`sprites.json` とコンポーズの対応を見るテストが落ちたら、オルトのコンポーズを書き出しの対象から外す形でテストに合わせる。直し方に迷ったら止めて最後に依頼者に報告する）

- [ ] **Step 4: 仮の絵と顔を作る**

- 生成器の `CHARS` に `{ id: 'ally16', color: '#8ad0a0', weapon: 'staff', frame: 32 }`、`ROLES` に `['role-kaifuku', 'staff', '#8ad0a0']` を足す
- `--face <ID>...` を足す（「決めたこと」の仮の顔）。`CHARS` にある ID だけ受け付け、PNG がすでにあれば 1 で終わる。冒頭のコメントの「顔は書かない」を「顔は `--face` のときだけ、まだ無い PNG だけを書く」に直す

Run: `node tools/gen-placeholder-sprites.mjs ally16 role-kaifuku && node tools/gen-placeholder-sprites.mjs --face ally16`
Expected: 4 つの PNG ができる。もう一度 `node tools/gen-placeholder-sprites.mjs --face ally16` を流すと 1 で終わり、PNG は変わらない（`git status` で差分なし）

- [ ] **Step 5: 定義・加入・セリフを書く**

- `assets/units/ally16.json`: 「決めたこと」の名前・役・色、`"attack": "heal"`、`"skillId": "teate"`、`"combat": true`、`"xpRate": 0.5`、能力・伸び・射程・攻撃の間隔・速さはミストの値の写し、`sprites` は ally06 の形（`role-kaifuku.png`・`ally16-face.png`・`ally16-face-small.png`・`ally16-map.png`、コマ数も ally06 と同じ）
- `stage2.json` の `joins` の ally05 の後に `{ "unitId": "ally16", "level": <ally05 と同じ>, "talk": [ 「決めたこと」の 3 行 ] }`
- `allies.json` に「決めたこと」の 4 行

- [ ] **Step 6: テストと型チェック**

Run: `npx tsc --noEmit && npm test`
Expected: 型エラー 0、全件 PASS（`sheet-size.test.ts` が仮のシートの大きさを見る。`registry.test.ts` の「仲間は 15 人」がそのまま通る）

- [ ] **Step 7: 画面で確かめる**

README「描画と入力をブラウザで確認する」の CDP の手順で撮る: ステージ 2 の開始の会話（ally05 の後に ally16 の会話が続く）、戦闘中に ally16 が味方を回復する様子（緑の輪）、カード（種別「回復」・「回復力」・手当ての説明）、ステージ 7 の開始の会話（ピコだけが加わる）。撮った PNG は結果の文書の付録に置き、最後に依頼者にまとめて見せる（PNG を埋め込んだ HTML を Artifact で）

- [ ] **Step 8: README を直す**

「仮の絵の作り直し」の今の仮の絵の一覧から ally13 を消し、ally16（マップの絵・顔）と `role-kaifuku` を足し、`--face` の使い方を足す。README にオルト・ally13 の記述がほかにあれば消す（`grep -n "ally13\|オルト" README.md CLAUDE.md`）。

- [ ] **Step 9: コミット**

オルトを外すだけのコミットはテストが落ちる（14 人）ので、1 つのコミットにする:

```bash
git add -A assets tools src sprites.json README.md
git commit -m "feat: オルトを仲間から外し、回復専門の仲間 ally16 を仮の絵で足してステージ 2 で加える"
```

---

### Task 6: ボットで回復専門の仲間を味方に付いて歩かせる

**Files:**
- Modify: `src/core/balance.ts`（`botCommands` の `targetFor`）
- Test: `src/core/balance.test.ts`

**Interfaces:**
- Consumes: Task 3 の `attack === 'heal'`

- [ ] **Step 1: 失敗するテストを書く**

`src/core/balance.test.ts`（場を `createBattleState` で作り、`beginBattle` の後に `botCommands` を 1 回呼ぶ）:

```ts
it('heal のユニットには、敵でなく HP の割合が一番低い味方（自分を除く）の方へ move を出す', () => {
  // ally16 と、HP 80% のロラン・HP 40% のイネスを置き、敵は ally16 の近くに置く
  // ally16 の move の dest が、敵よりイネスに近い
});

it('味方が全員満タンなら一番近い味方の方へ向かう', () => {});
```

- [ ] **Step 2: 失敗を確かめる**

Run: `npx vitest run src/core/balance.test.ts -t "heal のユニット"`
Expected: FAIL（敵へ向かう）

- [ ] **Step 3: 実装する**

`targetFor` の先頭近く（村へ行く役・説得の役の判定の後）で、`u.attack === 'heal'` なら「決めたこと」の決め方で相手を選び、`{ key: \`heal:${ally.uid}\`, dest: toward({ ...ally.pos }) }` を返す。ほかに生きている味方がいなければ、今の決め方へ進む。冒頭のコメント（ボットの動きの説明）に 1 行足す。

- [ ] **Step 4: テスト**

Run: `npm test`
Expected: 全件 PASS。`balance.test.ts` の時間が大きく延びていないこと（`npx vitest run src/core/balance.test.ts` の Duration を Task 1 の前と比べ、結果の文書に書く）

- [ ] **Step 5: README を直す**

「難易度を測る」のボットの項に「回復専門の仲間（`attack: "heal"`）は敵へ向かわず、HP の割合が一番低い味方（全員満タンなら一番近い味方）に付いて歩く」を足す。

- [ ] **Step 6: コミット**

```bash
git add src README.md
git commit -m "feat: ボットで回復専門の仲間を弱った味方に付いて歩かせる"
```

---

### Task 7: 通しの表に仲間ごとのレベルを出す（`xpRate` を測るため）

**Files:**
- Modify: `src/core/balance-measure.ts`（`ThroughRun`・`playThrough`・`RESULTS_VERSION`・`runProblem`・新しい集計と表）
- Modify: `tools/balance.ts`・`tools/balance-report.ts`（表を出す）
- Test: `src/core/balance-measure.test.ts`

**Interfaces:**
- Produces:
  - `ThroughRun.levelsOnArrival: Record<string, number>`（そのステージに着いたときの、仲間全員（`partyIds`）のレベル）
  - `RESULTS_VERSION = 2`（`RawResults.version: 2`。古い JSON は `mergeResults` が版の違いで弾く）
  - `summarizeMemberLevels(reg: Registry, runs: ThroughRun[][]): { stageId: string; reached: number; levels: { id: string; mean: number; count: number }[] }` — 最後のステージ（`reg.stages` の最後）に着いた通しだけを使い、仲間ごとのレベルの平均（その仲間がいた通しの数 `count`）を `partyIds` の並びで返す
  - `formatMemberLevelTable(reg: Registry, s: ReturnType<typeof summarizeMemberLevels>): string` — `| 仲間 | 平均Lv | 通しの数 |`（名前は `reg.units` の `name`）。着いた通しが 0 なら「最後のステージに着いた通しが無い」の 1 行

- [ ] **Step 1: 失敗するテストを書く**

`src/core/balance-measure.test.ts`:
- 手で作った `ThroughRun[][]`（2 本。1 本は最後のステージに着き、もう 1 本は途中で止まる）で `summarizeMemberLevels` が着いた 1 本だけの平均を返す
- `formatMemberLevelTable` の見出しと 1 行
- `mergeResults` が `version: 1` の JSON を弾く
- `playThrough(reg, 1, reg.stages.slice(0, 2))`（倍率 1 の登録簿。`balance.test.ts` の作り方）の各要素に `levelsOnArrival` があり、ステージ 1 に着いたときは全員 1

- [ ] **Step 2: 失敗を確かめる**

Run: `npx vitest run src/core/balance-measure.test.ts`
Expected: FAIL

- [ ] **Step 3: 実装する**

`playThrough` で `avgLevelOnArrival` を出す所で `levelsOnArrival` も作る。`tools/balance.ts` と `tools/balance-report.ts` は、通しの表の後に「仲間ごとのレベル（<最後のステージ> に着いたとき）」の見出しと `formatMemberLevelTable` を出す。`.github/workflows/balance.yml` が JSON の版に頼っていないかを見る（頼っていれば合わせる）。

- [ ] **Step 4: テスト**

Run: `npx tsc --noEmit && npm test`
Expected: 型エラー 0、全件 PASS

- [ ] **Step 5: README を直す**

「難易度を測る」の通しの項に「通しの表の後に、最後のステージに着いたときの仲間ごとの平均レベルを出す（`xpRate` を決めるため）」を足し、`--json` の版が 2 になったことを書く。

- [ ] **Step 6: コミット**

```bash
git add src tools README.md .github
git commit -m "feat: 通しの結果に仲間ごとのレベルを出す"
```

---

### Task 8: 回復専門の仲間の数字と `xpRate` を測って決める

**Files:**
- Modify: `assets/units/ally16.json`・`assets/skills.json`（`teate`）・`src/core/hp-scale.test.ts`（`teate` の倍率 1 の基本量）
- Modify: `docs/superpowers/specs/<実施日>-healer-ally-results.md`

**Interfaces:**
- Consumes: Task 1〜7 のすべて

- [ ] **Step 1: 仮の値で測る**

Run: `npm run balance -- --seeds 10 --json /tmp/healer-try1.json`
Expected: 表が出る。結果の文書の「2. 回復専門の仲間（仮の値）」に、ally16 の値（能力・伸び・射程・間隔・手当ての 3 つ・`xpRate`）と表を写す。Task 1 Step 7 の基準と、クリア(秒)・時間切れ(%) をステージごとに並べる（ステージ 2 からは編成の候補に ally16 が入り、ステージ 7 からはオルトがいなくなるので、ランダムな編成の選ばれ方も変わる。差のすべてが回復のせいではないことを書き添える）

- [ ] **Step 2: 回復の量を直して測り直す（最大 3 回）**

直す条件（どれか 1 つ）:
- 時間切れ(%) が 0 でないステージがある
- 基準でクリア(秒) が 300 以下だったステージが 300 を超えた

直し方: ally16 の `power` と `growth.power`、手当ての倍率 1 の基本量を、それぞれ半分（切り捨て。`power` と基本量は 1 未満にしない）にし、`skills.json` の `teate.heal` を `round(基本量 × hpScale)` に掛け直す（`hp-scale.test.ts` の一覧も直す）。直すたびに `--seeds 10` で測って結果の文書に足す。
止める条件: 上の 2 つのどちらにも当たらない。3 回で止まらなければ、当たるステージが一番少ない値で止め、ステージと秒数を結果の文書に書いて最後に依頼者に報告する（ほかの仲間・敵の値は動かさない）。
直す条件に当たらなければ、仮の値をそのまま決めた値にする（設計の「回復量は低く」を超えて強める直しはしない）。

- [ ] **Step 3: 決めた値を 40 シードで確かめる**

Run: `npm run balance -- --json /tmp/healer-final.json`
Expected: 時間切れ(%) が全ステージ 0、基準で 300 以下だったステージが 300 以下。表を結果の文書の「3. 決めた値」に写す

- [ ] **Step 4: `xpRate` を通しで測る**

Run: `npm run balance -- --no-stages --through --seeds 10 --json /tmp/healer-through1.json`（時間がかかる。背景で流し、タイムアウトを長く取る）
Expected: 通しの表と仲間ごとのレベルの表が出る。結果の文書の「4. 経験値の倍率」に写す

決め方: ally16 の平均レベルが、ほかの仲間の平均レベルの中央値より低ければ、0.5 を決めた値にする。低くなければ、`xpRate` を半分にして測り直す（最大 2 回）。2 回で低くならなければ、一番低かった値で止めて記録し、最後に依頼者に報告する。ミストの平均レベルも並べて書く（ミストが際限なく上がる件の参考。この工程では直さない）

- [ ] **Step 5: `npm test` の時間を確かめる**

Run: `time npm test` と `time npm run test:full`
Expected: 全件 PASS。工程 2 の 9 節の秒数（`npm test` 約 36 秒・`test:full` 約 41 秒）と並べて書く。1.5 倍を超えて延びたら、延びたテストのファイル名と秒数を書いて最後に依頼者に報告する（直し方は相談）

- [ ] **Step 6: 結果の文書を仕上げる**

冒頭「作成時点のログ。設計は `2026-12-12-balance-overhaul-design.md`、計画は `../plans/2026-12-12-healer-ally.md`」。各回の値と表、決めた値（ally16 の能力・伸び・射程・間隔、手当ての 3 つ、`xpRate`）、技の量の式の直しの前後（Task 1）、オルトを外したこと、帯に入らなかったステージ、`npm test` の時間、付録に Task 5 の画面の PNG。

- [ ] **Step 7: コミット**

```bash
git add assets src/core/hp-scale.test.ts docs/superpowers/specs/*-healer-ally-results.md
git commit -m "feat: 回復専門の仲間の数字と経験値の倍率を測って決める"
```

コミットの本文に、決めた `xpRate` と全ステージのクリア(秒)の範囲・時間切れを書く。

---

### Task 9: 正典と進捗を今の状態に直す

**Files:**
- Modify: `README.md`（「難易度を測る」の測定の記録の行）
- Modify: `CLAUDE.md`（`npm test` の秒数が変わったときだけ）
- Modify: `HANDOVER.md`（`## 進捗`）

- [ ] **Step 1: README を直す**

工程 2 の結果の文書へのリンクの次に、「工程 3（回復専門の仲間）の測定は `docs/superpowers/specs/<実施日>-healer-ally-results.md`」を足す。

- [ ] **Step 2: CLAUDE.md を直す（必要なときだけ）**

Task 8 Step 5 の秒数が CLAUDE.md の記述（`npm test` 約 35 秒・`test:full` 約 40 秒）から変わっていたら、測った値に直す。

- [ ] **Step 3: HANDOVER.md の進捗を直す**

```markdown
## 進捗
作業: バランスの作り直し
工程:
1. バランステストの作り直し（完了）
2. 最大 HP を増やす（完了）
3. 回復専門の仲間（完了）
4. 必要経験値と想定レベル ← 今ここ
段階: 設計の相談
次にやること:
- 工程 4（必要経験値と想定レベル）の実装計画を書く
- 工程 1 の PR のマージ後に、Actions の `balance`（Run workflow）を 1 度動かし、表と job summary が出ることを確かめる（保留した直し: job summary の npm 見出し 2 行、`stages` 入力の空白と重複）
```

工程 3 で依頼者に報告することが残っていれば（帯に入らなかったステージ・`npm test` の延び・止まらなかった調整・画面の確認）、「次にやること」に 1 行ずつ足す（結果の文書へのリンクつき）。

- [ ] **Step 4: 台帳を写す（サブエージェント方式で進めたときだけ）**

`.superpowers/sdd/<この計画>/progress.md` を `docs/superpowers/ledgers/<実施日>-healer-ally.md` に写す（CLAUDE.md「ドキュメントの扱い」）。

- [ ] **Step 5: 全体を確かめる**

Run: `npm run build && npm test`
Expected: 型チェック・ビルド成功、全件 PASS

- [ ] **Step 6: コミット**

```bash
git add README.md CLAUDE.md HANDOVER.md docs/superpowers/ledgers
git commit -m "docs: 回復専門の仲間を README と HANDOVER の進捗に反映する"
```

push と PR は依頼者の指示を待つ。依頼者に最後にまとめて伝えるもの: 画面の PNG（Artifact）、帯に入らなかったステージ、止まらなかった調整、`npm test` の延び。

---

## 依頼者に確かめたこと・確かめること

決まったこと（2026-12-12）:
1. 技の量の攻撃力の分にも最大 HP の倍率を掛け、おまじない・ダメージの技の効き目を倍率 1 のときに戻す（Task 1）
2. 仲間の上限（15 人）は変えず、オルト（ally13）を外して入れ替える（Task 5）

確かめること:
1. オルトの元の絵（`pixel-asset-forge/` の部品とコンポーズ・`illust-asset-forge/characters/ally13/`）も消すか（計画は残す前提。消すなら Task 5 Step 3 で一緒に消す）
