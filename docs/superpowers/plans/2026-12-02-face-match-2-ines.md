# 工程 4 の PR 2: イネスを新しい顔に合わせる Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** イネス（`ines`、弓）のマップの絵を顔に合わせる: ①胸まで届く淡いピンクの長い髪を足す ②頭巾を赤にする ③赤い襟巻きを足す ④背中の矢筒を足す。肌は PR 1 で白い肌になっている。

**Architecture:** イネスの芯 `assets/part/body/ines/` には、頭巾（色の名前は `hair_violet_*` だが、依頼者の判断で頭の桃紫は髪でなくバンダナ。HANDOVER の issue #23 の記録）とピアスが入ったままなので、まず `tools/cut_layers.cut` で頭巾とピアスを部品に切り出す（組んだ絵は画素まで同じ）。そのあと、変える場所を赤枠で見せ、依頼者の指示を受けてから、部品を 1 つずつ単体で描いて見せ、組む。手本はユナ（ally12。頭巾・ポニーテール・同じ弓と拳）とミラ（ally15。長い髪の前と後ろの部品）。

**Tech Stack:** Python 3（`pixel-asset-forge/.venv`）、TypeScript のゲーム（`npm test`・`npm run build`）。

**Spec:** `docs/superpowers/specs/2026-12-02-unit-art-face-match-design.md`（「直すこと」のイネスの行、「1 人ずつの進め方」、人ごとの注意のイネス）。前の PR の計画は `docs/superpowers/plans/2026-12-02-face-match-1-skin.md`

## Global Constraints

- PR 1（肌）が develop にマージされてから、develop から `feat/face-match-ines` を切る
- 部品・設定の名前はゲームの ID（`ines`）を使う: 頭巾 `head/ines/head_ines_<dir>_base`、髪 `hair/ines/hair_ines_<dir>_base` と後ろ `hair_ines_back_<dir>_base`、服と装飾品 `cloth/ines/cloth_ines_<dir>_base`、矢筒 `cloth/ines/quiver_ines_<dir>_base`（矢筒の部品の置き場・名前は Task 3 で見せて変えてよい）
- 部品は完全な単品で描く。体＋拳だけで描き、腕の部品は作らない。髪は隠れる所も含めた完全な形で描き、前後で左右の位置を合わせる。被り物は全周を輪郭で閉じる。頭の高さ（y≤14）の髪は頭巾の縁の幅の外に出せない（`head_cover_check`。ユナの解き方は SPEC のユナの節）。後ろで束ねない長い髪の房の決まりはミラ・ユナの節を見る
- 承認された重なり順（`checks/ines.json` の `orders` の CORE・bow・arrow・bow_hand・arrow_hand の並び）は変えない。新しい部品は CORE の直後（髪の後ろは CORE の直前、ユナと同じ）に足し、その置き場を赤枠のページに書いて見せる
- 絵の直し方: **描く前に**変える場所を赤枠の絵（今の絵・赤枠・印なしの 3 枚、4 方向）で Artifact に見せ、依頼者の指示を受けてから描く。描く前に確認の道具・書き出し・テストを流さない。描いたら部品を単体で顔と並べて見せ、OK をもらってから組んだ絵へ進む。複数の直しは 1 つずつ。描いた後は前後と差分を赤枠で見せ、変えた画素の数を書く。「戻して」は `git revert`
- 新しい色見本は描く前に `probe_colors.py --candidate … --against …` で、輪郭・白い肌 `pale_*`・服の黄 `clothes_gold_*`・弓と矢の色・互いの明中暗の組と測り、HARD 0 件にする。`--pairs` は使わない。武器は武器専用の色なので、矢筒（持ち物でなく装備）は種類 `weapon`・`blade` の色にしない
- 確認の道具で落ちたら道具に従って絵を直す。例外（`exceptions`・`open_chars`）で通さない。道具の判定が変わる案は自分で決めず依頼者に聞く。重なり順で部品が隠れることは課題にしない
- 共有している部品は変えない: `fist/ines`・`equip/bow`・`equip/arrow` はユナ（ally12）も使う。変える必要が出たら、イネス用に分ける案を赤枠で見せる
- 顔 `illust-asset-forge/characters/ines/face.png` は変えない（前後で SHA-256 を比べる）
- 書き出し 3 段・Bash の止まる書き方・メモリ・コミット・PR・台帳の決まりは PR 1 の計画の Global Constraints と同じ（台帳は `.superpowers/sdd/2026-12-02-face-match-2-ines/progress.md`、写し先は `docs/superpowers/ledgers/2026-12-02-face-match-2-ines.md`）

## 調べてある事実（2026-12-02）

- 芯 `body/ines/` は 32 枚（4 方向 × `base`・`idle2`・`walk_a`・`walk_b`・`atk_wind`・`atk_draw`・`atk_release`・`atk_hit`）。頭の行（y0〜14）は 4 方向とも全コマで base と同じなので、頭巾・髪・服の部品は向きごとに `base` の 1 枚でよい（ユナと同じ）
- 芯の頭巾の文字は `e f g h`（`hair_violet_{hi,base,shadow,dark}`、色見本 `orchid_*`）、ピアスは `i j`（`earring_deep`・`earring_base`、種類は装飾品。`ISSUES.md`「イネスのピアスは芯に描かれている」）。`checks/ines.json` は `"head_chars": "efgh"`、`orders` は CORE と弓・矢・2 つの拳だけ
- 顔（`illust-asset-forge/characters/ines/face.png`）: 淡いピンクのまっすぐな長い髪（額の上で分け、顔の両側と背中へ胸まで垂れる）、頭頂から後ろを覆う赤い頭巾、首の赤い襟巻き、黄色の服、向かって左の肩の後ろに茶の矢筒（矢羽根が見える）と、胸を斜めに渡る茶の紐
- ユナ（ally12）の `checks/ally12.json` の部品の並び（`hair_ally12_back`・CORE・`eye_E0`・`cloth_ally12`・`hair_ally12`・`head_ally12`）が手本。イネスの目は芯に入ったままにする（今回は分けない）
- `gen/ines/ines_layers.py` と `tools/parts_export.py` の UnitDef は古い色の名前で動かない（`ISSUES.md`）。切り出しは `tools/cut_layers.cut` を scratchpad のスクリプトから呼ぶ

## Review Focus

1. 淡いピンクの髪が白い肌と区別できない（どちらも明るい暖色）。→ Task 3 で髪の各段を `pale_*` と測り、Task 4 で `check_colors.py` が新しい hard failure を出さない。正面で顔の横の髪と頬の境に輪郭か暗い段が入る
2. 長い髪が弓・矢・弓を引く拳と重なって、攻撃のコマで何が何か分からない。→ Task 5 で 32 コマを再生ページに並べ、`order_check`・`weapon_mirror`・`fist_check` が通る（重なり順で隠れるのは課題にしない）
3. 頭巾の外へ頭の高さの髪がはみ出す。→ `head_cover_check` が通る（`unit_rules.py` の 1 項目）
4. 矢筒が弓・矢と同じ色に見える。→ Task 3 で矢筒の色を弓の `bow_*`・矢の色と測り HARD・WARN 0 件。矢筒の色の種類は `cloth` などで、`weapon`・`blade` にしない
5. 共有している部品が変わってユナの絵まで変わる。→ Task 5 で `git status assets/images` が `ines-map.png` だけ

---

### Task 1: 準備

- [ ] **Step 1:** PR 1 が develop にマージされたことを確かめ、develop を fetch して最新にし、`feat/face-match-ines` を切る。台帳を作り、`Ruling:` に実装の進め方（Native など）と「push・PR・マージは依頼者の合図を待つ」を書く
- [ ] **Step 2:** HANDOVER の `## 進捗` を PR 2 の実装に直してコミット

### Task 2: 芯から頭巾とピアスを部品に切り出す（見た目は変えない）

**Files:**
- Create: `pixel-asset-forge/assets/part/head/ines/head_ines_{down,up,left,right}_base.txt`（文字 `e f g h` と接する輪郭）、`pixel-asset-forge/assets/part/cloth/ines/cloth_ines_{down,left,right}_base.txt`（ピアスの `i j`。背面に見えなければ作らない）
- Modify: `pixel-asset-forge/assets/part/body/ines/core_*.txt`（32 枚。切り出した画素を抜く）、`pixel-asset-forge/compose/ines.json`、`pixel-asset-forge/checks/ines.json`

**Interfaces:**
- Produces: 部品名 `head_ines`（`{"head": true}`）・`cloth_ines`（`{}`）。`orders` は、down・right が `CORE, cloth_ines, head_ines, …（今の弓・矢・拳の順）`、up・left が `…（今の矢・弓・拳の順）, CORE, cloth_ines, head_ines`。`head_chars` は `""`

- [ ] **Step 1:** 切り出す前の 32 コマ（`assets/unit/ines/`）を scratchpad に写す
- [ ] **Step 2:** scratchpad のスクリプトで、各向きの `core_<dir>_base` から `cut_layers.cut` で頭巾（`e f g h`）とピアス（`i j`）を切り出して部品のファイルにし、32 枚の芯からその画素を抜く。`compose/ines.json` の各コマに 2 つの層を足し、`checks/ines.json` を上の Interfaces にする
- [ ] **Step 3:** 確かめる: `compose.py compose/ines.json --check` が終了コード 0、組んだ 32 コマが Step 1 の写しと画素まで同じ、`unit_rules.py checks/ines.json` が終了コード 0。**道具が切り出した部品を落とし（例: `part_outline` が頭巾の輪郭の欠けを落とす）、見た目を変えずには通せないときは**、この Task ではコミットせず、Task 4 の頭巾の描き直しと一緒にする（`Ruling:` に何が落ちたかを書く）
- [ ] **Step 4:** 通ったらコミット `refactor: イネスの芯から頭巾とピアスを部品に分ける`

### Task 3: 変える場所を赤枠で見せる（描かない）

**Files:** scratchpad の HTML だけ（コミットしない）

- [ ] **Step 1:** 顔と見比べて、変える所を短く書く: ①頭巾を赤に（形は今のまま、または顔に合わせて頭頂から後ろを覆う形）②長い髪（前の部品: 額の分け目と顔の両側に垂れる房。後ろの部品: 背中へ胸の高さまで）③赤い襟巻き（首の行）④矢筒（向かって左の肩の後ろ。紐が胸を斜めに渡るか）
- [ ] **Step 2:** 新しい色見本の候補（髪のピンク 3 段・頭巾の赤 3 段・襟巻きの赤（頭巾と同じ色見本を別の用途の色で指してよい）・矢筒の茶）を顔の画素から測り、`probe_colors.py` で Global Constraints の相手と測る。HARD・WARN と直した値を台帳に書く
- [ ] **Step 3:** 4 方向の、今の絵・変える場所の赤枠・印なしの 3 枚と、顔と、色の候補の見本、新しい部品の重なり順の置き場所を 1 枚の HTML にして Artifact で見せる。**依頼者の指示を待つ**（もっと長く・短く・右・左、描く・描かない）

### Task 4: 部品を 1 つずつ描く

**Files:**
- Create／Modify: `head/ines/`・`hair/ines/`（前と後ろ）・`cloth/ines/`（襟巻きとピアス）・矢筒の部品（Task 3 で決めた置き場）、`pixel-asset-forge/palette/swatches.json`・`palette/uses/unit.json`（新しい色）、`compose/ines.json`・`checks/ines.json`（部品を足す。`hair_ines`・`head_ines` は `{"head": true}`、`hair_ines_back`・`cloth_ines`・矢筒は `{}`）

- [ ] **Step 1:** 頭巾 → 髪（前と後ろ）→ 襟巻き → 矢筒の順に、1 つずつ。各部品は 4 方向を単体で描き、顔と並べて評価（形・輪郭・色）し、単体の HTML を Artifact で見せ、依頼者の OK を待ってから次の部品へ進む。指示で直すときは、描く前に赤枠で見せる
- [ ] **Step 2:** 全部の部品の OK が出たら、正面を組んで見せる（`compose.py compose/ines.json --frames down_base --out <scratchpad>/cand`）

### Task 5: 組む・確かめる・書き出す

**Files:**
- Modify: `pixel-asset-forge/assets/unit/ines/`（32 コマ）、`assets/images/ines-map.png`、`pixel-asset-forge/types/unit/SPEC.md`（イネスの部品・色・決めたことを「弓の持ち方」の近くに書き足す）、`pixel-asset-forge/ISSUES.md`（ピアスの行を消す）、`pixel-asset-forge/CLAUDE.md`（コマンドの例を変えたときだけ）

- [ ] **Step 1:** 32 コマを組み、次が全部通ること
  - `.venv/bin/python tools/validate.py` → 終了コード 0
  - `.venv/bin/python tools/check_colors.py` → hard failure は `ISSUES.md` 記録済みの杖の敵 2 体だけ
  - `.venv/bin/python tools/unit_rules.py checks/ines.json` → 終了コード 0（例外なし）
  - `.venv/bin/python tools/compose.py compose/ines.json --check` → 終了コード 0
  - `.venv/bin/python tools/sheet.py sheets/ines.txt` → 足元がそろう
  - `.venv/bin/python tools/ground_check.py ../ground-tiles.json` → 通る
- [ ] **Step 2:** 書き出し 3 段の後、`git status --short assets/images` が `ines-map.png` だけ。リポジトリ直下で `python3 tools/anim-page.py assets/units/ines.json out/anim/ines.html` を流し、前後の差分の赤枠（変えた画素の数）と一緒に Artifact で見せる
- [ ] **Step 3:** SPEC・ISSUES を直してコミット `feat: イネスに長い髪・赤い頭巾・襟巻き・矢筒を足して顔に合わせる`

### Task 6: 確かめ・引き継ぎ・最終レビュー

- [ ] **Step 1:** `npm run build`、forge の unittest、`npm run unit-view`（メモリを確かめてから）、背景で `npm test` を 1 回。`face.png` の SHA-256 が前と同じ
- [ ] **Step 2:** HANDOVER の `## 進捗` を直し（次は PR 3 ガウ。PR 3 の計画を書くところから）、台帳を写してコミット
- [ ] **Step 3:** ブランチ全体を最終レビューに出し、重要な指摘と Minor を直す（絵が変わるものは見せてから）。push・PR は依頼者が頼んだときだけ。PR の前に保留している課題の一覧を見せて、直す時期を聞く
