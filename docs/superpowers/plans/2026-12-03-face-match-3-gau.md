# 工程 4 の PR 3: ガウを新しい顔に合わせる Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ガウ（`gau`、短剣）のマップの絵を顔に合わせる: ①頭と肩を覆う大きな青緑のフード ②フードと一続きの青緑の外套と灰色の襟 ③目の横の赤い飾り（顔に無い）を消す。肌は PR 1 で白い肌になっている。

**Architecture:** ガウの芯 `assets/part/body/gau/`（24 枚）には、フード（文字 `e f p M N`、色の名前は `hood_*`）・目の横の赤い飾り（`i j k`、`hair_red_*`）・服が全部入ったままなので、まず `tools/cut_layers.cut` でフードと赤い飾りを部品に切り出す（組んだ絵は画素まで同じ）。そのあと、変える場所を赤枠で見せ、依頼者の指示を受けてから、部品を 1 つずつ単体で描いて見せ、組む。手本はセラ（ally06。フードと外套の作りと決まり）とイネス（PR 2。芯から被り物を切り出す手順）。赤い飾りは消すだけで、描き足さない。

**Tech Stack:** Python 3（`pixel-asset-forge/.venv`）、TypeScript のゲーム（`npm test`・`npm run build`）。

**Spec:** `docs/superpowers/specs/2026-12-02-unit-art-face-match-design.md`（「直すこと」のガウの行、「1 人ずつの進め方」、人ごとの注意のガウ）。前の PR の計画は `docs/superpowers/plans/2026-12-02-face-match-2-ines.md`

## Global Constraints

- PR 2（イネス）は PR #78 で develop にマージ済み。develop（fc650c0）から `feat/face-match-gau` を切ってある
- 部品・設定の名前はゲームの ID（`gau`）を使う: フード `head/gau/head_gau_<dir>_base`、外套と襟 `cloth/gau/cloth_gau_<dir>_base`。置き場・名前は Task 3 で見せて変えてよい
- 部品は完全な単品で描く。体＋拳だけで描き、腕の部品は作らない。被り物は全周を輪郭で閉じる。フードはセラの決まり（SPEC のセラの節。「髪より大きい」「顔の開口の内側の輪郭は顔の自前の輪郭に重ねる」）を見てから描く。ガウは髪の部品が無いので、`head_cover_check` が何を見るかを先に読む
- 承認された重なり順（`checks/gau.json` の `orders` の CORE・dagger・dagger_hand・free_hand の並び）は変えない。新しい部品は CORE の直後に足し、ユニットの向きごとの置き場を赤枠のページに書いて見せる（down: `CORE, cloth_gau, head_gau, dagger, …`、up: `dagger, …, CORE, cloth_gau, head_gau`、left: `dagger, dagger_hand, CORE, cloth_gau, head_gau, free_hand`、right: `free_hand, CORE, cloth_gau, head_gau, dagger, dagger_hand`。イネスの順と同じ考え）
- 絵の直し方: **描く前に**変える場所を赤枠の絵（今の絵・赤枠・印なしの 3 枚、4 方向）で Artifact に見せ、依頼者の指示を受けてから描く。描く前に確認の道具・書き出し・テストを流さない。描いたら部品を単体で顔と並べて見せ、OK をもらってから組んだ絵へ進む。複数の直しは 1 つずつ。描いた後は前後と差分を赤枠で見せ、変えた画素の数を書く。**見せる前に、拡大も含めて自分の目で確かめる**。「戻して」は `git revert`
- 新しい色見本は描く前に `probe_colors.py --candidate … --against …` で、輪郭・白い肌 `skin_pale_*`・服の紺 `clothes_dark_*`・短剣の刃と鍔・互いの明中暗の組と測り、HARD 0 件にする。`--pairs` は使わない。短剣は武器なので、外套・フードの色を種類 `weapon`・`blade` にしない
- 確認の道具で落ちたら道具に従って絵を直す。例外（`exceptions`・`open_chars`）で通さない。道具の判定が変わる案は自分で決めず依頼者に聞く。重なり順で部品が隠れることは課題にしない
- 共有している部品は変えない: 短剣 `equip/dagger/` は短剣の敵 4 体と盾持ちの敵（`dagger-*`・`shield-dagger-knight`）も使う。ガウ専用なのは芯 `body/gau/` と拳 `fist/gau/`。変える必要が出たら、ガウ用に分ける案を赤枠で見せる
- 一覧（設計の「直すこと」）に無い直し・質問を足さない。依頼者が赤枠を見て足すことはある
- 顔 `illust-asset-forge/characters/gau/face.png` は変えない（前後で SHA-256 を比べる）
- 書き出し 3 段・Bash の止まる書き方・メモリ・コミット・PR・台帳の決まりは PR 1・PR 2 の計画の Global Constraints と同じ（台帳は `.superpowers/sdd/2026-12-03-face-match-3-gau/progress.md`、写し先は `docs/superpowers/ledgers/2026-12-03-face-match-3-gau.md`）。push・PR・マージは依頼者が頼んだときだけ。PR の前に CodeRabbit の対象（`.coderabbit.yaml` のフィルタ後）の件数を数え、保留している課題の一覧を依頼者に見せて直す時期を聞く

## PR 2 で分かったこと（この PR に使う）

- 部品の切り出し（Task 2）で見た目を変えずに通せたら、そこでコミットしておくと、あとの描き直しの差分が小さくなる
- 依頼者は赤枠のページを見て、形・長さ・位置を細かく直す（イネスの三角巾は 3 回、髪の長さ、角の 1 画素）。部品ごとに、赤枠 → 指示 → 描く → 単体を見せる → OK、を省かない
- 組んだ絵を見ずに出して「おかしすぎる」と言われた。描いたら、拡大した絵を Read で自分で見て、顔と食い違う所を直してから出す
- 承認された重なり順は、依頼者の指示がない限り変えない。順を変える直しが出たら、何がどう変わるか（隠れる画素・出る画素）を先に伝える
- 生成スクリプト（scratchpad）は消える前提。描いたあとの部品ファイルが正で、スクリプトの再実行は手で直した部品を上書きする
- SPEC にガウの節（「ガウ（短剣・男・フードの外套、顔に合わせた見直し 2026-12-03）」）を足し、短剣の節の古い記述（芯に頭巾が入っている、赤い飾りがある、など）を直す。最終レビューで古い記述の直し漏れを指摘された
- 使わなくなった用途の色（赤い飾りの `hair_red_*` など）は `validate.py` の note に出る。どの部品も使わなくなったら palette から消す（敵が使っていないことを確かめてから）
- 進捗欄（HANDOVER の `## 進捗`）には、PR を開いた・マージしたことを書かない

## 調べてある事実（2026-12-03）

- 芯 `body/gau/` は 24 枚（4 方向 × `base`・`idle2`・`walk_a`・`walk_b`・`atk_wind`・`atk_hit`）。頭の行（y0〜14）は向きごとに全コマで base と同じかを Task 2 で確かめる（同じなら、頭の部品は向きごとに `base` の 1 枚でよい）
- 芯の文字: フード `e f M N p`（`hood_teal_hi`・`hood_hi`・`hood_base`・`hood_shadow`・`hood_hi`）、赤い飾り `i j k`（`hair_red_{hi,base,shadow}`。down・right は目の左の `i j j j`、left は `j k`）、服 `g h q r L`（`clothes_dark_*`）、襟 `v`（`collar_white`）、靴 `y`。`checks/gau.json` は `"head_chars": "efMN"`、`"eyes"`（down の目 x14・x17、y11〜12 など）
- 顔（`illust-asset-forge/characters/gau/face.png`）: 薄い青緑の短い髪、灰色の目、白い肌、頭と肩を覆う大きな青緑のフード、灰青の外套と灰色の襟。赤い飾りは無い
- `compose/gau.json` の層は短剣・短剣の拳・空き手の拳だけ。目は芯に入っている（`eye/E0` に分けるかは Task 3 で決める。分けるなら、セラ・イネスと同じ `eye_E0`）
- ガウの短剣・拳は短剣の敵 4 体が写しを使う（SPEC 短剣の節）。芯は敵の `body/enemy_male/`（男性の素体の複製）なので、ガウの芯を変えても敵は変わらない

## Review Focus

1. 大きなフードが肩まで広がり、空き手の拳・短剣の拳と重なって手や刃が分かりにくくなる。→ Task 5 で 24 コマを再生ページに並べ、`order_check`・`fist_check`・`weapon_check`・`blade_height` が通る（重なり順で隠れるのは課題にしない）
2. フードの影の色が顔の肌・目と区別できない。→ Task 3 でフードの各段を `skin_pale_*` と測り、Task 5 で `eye_check` が通る
3. 赤い飾りを消した跡に穴（透明）や不自然な 1 画素が残る。→ Task 4 で消した画素の下の色を決め、Task 5 で `body_check`・`part_outline` が通る
4. フードと外套が一続きに見えず、頭と肩の境で色の段が切れる。→ Task 3 の赤枠で境の行を見せ、依頼者の指示を待つ
5. 共有の短剣・敵の絵が変わる。→ Task 5 で `git status assets/images` が `gau-map.png` だけ

---

### Task 1: 準備

- [ ] **Step 1:** `feat/face-match-gau` にいること（develop fc650c0 から切ってある）を確かめ、台帳 `.superpowers/sdd/2026-12-03-face-match-3-gau/progress.md` を作る。`Ruling:` に実装の進め方（Native など）と「push・PR・マージは依頼者の合図を待つ」を書く
- [ ] **Step 2:** HANDOVER の `## 進捗` を PR 3 の実装に直してコミット（PR・ブランチ・日付は書かない）

### Task 2: 芯からフードと赤い飾りを部品に切り出す（見た目は変えない）

**Files:**
- Create: `pixel-asset-forge/assets/part/head/gau/head_gau_{down,up,left,right}_base.txt`（文字 `e f p M N` と接する輪郭）、`pixel-asset-forge/assets/part/cloth/gau/ornament_gau_{down,left,right}_base.txt`（赤い飾り `i j k`。背面に見えなければ作らない。Task 4 で消すので、名前は切り出し用）
- Modify: `pixel-asset-forge/assets/part/body/gau/core_*.txt`（24 枚。切り出した画素を抜く）、`pixel-asset-forge/compose/gau.json`、`pixel-asset-forge/checks/gau.json`

**Interfaces:**
- Produces: 部品名 `head_gau`（`{"head": true}`）・`ornament_gau`（`{}`）。`orders` は、down が `CORE, ornament_gau, head_gau, dagger, dagger_hand, free_hand`、up が `dagger, dagger_hand, free_hand, CORE, ornament_gau, head_gau`、left が `dagger, dagger_hand, CORE, ornament_gau, head_gau, free_hand`、right が `free_hand, CORE, ornament_gau, head_gau, dagger, dagger_hand`。`head_chars` は `""`

- [ ] **Step 1:** 切り出す前の 24 コマ（`assets/unit/gau/`）を scratchpad に写す
- [ ] **Step 2:** scratchpad のスクリプトで、向きごとの `core_<dir>_base` から `cut_layers.cut` でフード（`e f p M N`）と赤い飾り（`i j k`）を切り出して部品のファイルにし、24 枚の芯からその画素を抜く（`idle2`・`walk_*`・`atk_*` の頭の行が base と違えば、違うコマの分も部品にするか、違う理由を台帳に書く）。`compose/gau.json` の各コマに 2 つの層を足し、`checks/gau.json` を上の Interfaces にする
- [ ] **Step 3:** 確かめる: `compose.py compose/gau.json --check` が終了コード 0、組んだ 24 コマが Step 1 の写しと画素まで同じ、`unit_rules.py checks/gau.json` が終了コード 0。道具が切り出した部品を落とし、見た目を変えずには通せないときは、この Task ではコミットせず、Task 4 の描き直しと一緒にする（`Ruling:` に何が落ちたかを書く）
- [ ] **Step 4:** 通ったらコミット `refactor: ガウの芯からフードと赤い飾りを部品に分ける`

### Task 3: 変える場所を赤枠で見せる（描かない）

**Files:** scratchpad の HTML だけ（コミットしない）

- [ ] **Step 1:** 顔と見比べて、変える所を短く書く: ①フード（頭と肩を覆う大きな形。セラのフードとの違い。顔の開口の形）②外套と襟（フードと一続きの青緑の外套、灰色の襟。肩・胸・どこまでか。服の紺をどこまで残すか）③赤い飾りを消す（消した所の色）
- [ ] **Step 2:** 新しい色見本の候補（フードの青緑 3 段・外套の青緑・襟の灰色）を顔の画素から測り、`probe_colors.py` で Global Constraints の相手と測る。HARD・WARN と直した値を台帳に書く。既存の `hood_*`・`collar_white` を使えるなら新しい色は足さない
- [ ] **Step 3:** 4 方向の、今の絵・変える場所の赤枠・印なしの 3 枚と、顔と、色の候補の見本、新しい部品の重なり順の置き場所を 1 枚の HTML にして Artifact で見せる。**依頼者の指示を待つ**（もっと大きく・小さく・長く・短く、描く・描かない）

### Task 4: 部品を 1 つずつ描く

**Files:**
- Create／Modify: `head/gau/`（フード）・`cloth/gau/`（外套と襟。赤い飾りの部品は消す）、`pixel-asset-forge/palette/swatches.json`・`palette/uses/unit.json`（新しい色を足すときだけ。使わなくなった色は敵が使っていなければ消す）、`compose/gau.json`・`checks/gau.json`（部品を足す・消す。`head_gau` は `{"head": true}`、`cloth_gau` は `{}`）

- [ ] **Step 1:** フード → 外套と襟 → 赤い飾りを消す、の順に、1 つずつ。各部品は 4 方向を単体で描き、顔と並べて評価（形・輪郭・色）し、拡大して自分で見てから、単体の HTML を Artifact で見せ、依頼者の OK を待って次へ進む。指示で直すときは、描く前に赤枠で見せる
- [ ] **Step 2:** 全部の OK が出たら、正面を組んで見せる（`compose.py compose/gau.json --frames down_base --out <scratchpad>/cand`）

### Task 5: 組む・確かめる・書き出す

**Files:**
- Modify: `pixel-asset-forge/assets/unit/gau/`（24 コマ）、`assets/images/gau-map.png`、`pixel-asset-forge/types/unit/SPEC.md`（ガウの節を足し、短剣の節の古い記述を直す）、`pixel-asset-forge/ISSUES.md`（ガウの部品に関わる行があれば直す・消す）

- [ ] **Step 1:** 24 コマを組み、次が全部通ること
  - `.venv/bin/python tools/validate.py` → 終了コード 0
  - `.venv/bin/python tools/check_colors.py` → hard failure は `ISSUES.md` 記録済みの杖の敵 2 体だけ
  - `.venv/bin/python tools/unit_rules.py checks/gau.json` → 終了コード 0（例外なし）
  - `.venv/bin/python tools/compose.py compose/gau.json --check` → 終了コード 0
  - `.venv/bin/python tools/sheet.py sheets/gau.txt` → 足元がそろう
  - `.venv/bin/python tools/ground_check.py ../ground-tiles.json` → 通る
- [ ] **Step 2:** 書き出し 3 段（`export.build()` → `enemy_build.py --all` → `export.export(...)`）の後、`git status --short assets/images` が `gau-map.png` だけ。前後の差分の赤枠（変えた画素の数）と、動きの再生ページ（リポジトリ直下で `python3 tools/anim-page.py assets/units/gau.json out/anim/gau.html`）を Artifact で見せる
- [ ] **Step 3:** SPEC・ISSUES を直してコミット `feat: ガウに大きなフードと外套を足して顔に合わせる`

### Task 6: 確かめ・引き継ぎ・最終レビュー

- [ ] **Step 1:** `npm run build`、forge の unittest、`npm run unit-view`（メモリを確かめてから）、背景で `npm test` を 1 回。`face.png` の SHA-256 が前と同じ
- [ ] **Step 2:** HANDOVER の `## 進捗` を直し（次は PR 4 ガルムの計画を書くところから）、台帳を写してコミット
- [ ] **Step 3:** ブランチ全体を最終レビューに出し、重要な指摘と Minor を直す（絵が変わるものは見せてから。SPEC の古い記述の直し漏れも見る）。push・PR は依頼者が頼んだときだけ。PR の前に保留している課題の一覧を見せて、直す時期を聞く
