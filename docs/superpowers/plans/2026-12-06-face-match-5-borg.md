# 工程 4 の PR 5: ボルグを新しい顔に合わせる Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ボルグ（`ally05`、32px、剣と盾）のマップの絵を顔に合わせる: ①鎧の色（黒に近い濃い灰に金の縁）②襟（高い黒い襟）③髪の形（後ろへ逆立つ尖った毛先。色は合っている）。肌・脚・盾の形・剣は触らない。

**Architecture:** ボルグは部品で組んである（芯 `body/ally05/` 24 枚・髪 `hair/ally05/`・鎧 `cloth/ally05/`・盾 `equip/shield/ally05/`・拳 `fist/ally05/`・剣と目はロランと共有）。切り出しの作業は要らない。変える場所を赤枠で見せ、依頼者の指示を受けてから、髪 → 鎧（色・襟）の順に 1 つずつ単体で描いて見せ、組む。手本は PR 3（ガウ）・PR 4（ガルム）の手順。

**Tech Stack:** Python 3（`pixel-asset-forge/.venv`）、TypeScript のゲーム（`npm test`・`npm run build`）。

**Spec:** `docs/superpowers/specs/2026-12-02-unit-art-face-match-design.md`（「直すこと」のボルグの行、「1 人ずつの進め方」、人ごとの注意のボルグ、「共有している部品」）。前の PR の計画は `docs/superpowers/plans/2026-12-05-face-match-4-garum.md`

## Global Constraints

- PR 4（ガルム）は PR #80 で develop にマージ済み。ホットフィックス（PR #81）と release（#82）も済み。develop（dd3274ba）から `feat/face-match-borg` を切った
- 部品・設定の名前は今のまま（ID `ally05`）
- 32px の決まり: 足元 y=30、背丈 24〜26。ボルグは背丈 26px の上限で、頭頂は row 5 まで。髪の毛先は上へ伸ばせない（SPEC ボルグの節）
- 部品は完全な単品で描く。体＋拳だけで描き、腕の部品は作らない。髪は完全な形 1 本（SPEC「部品で組む規約」）
- 承認された重なり順（`checks/ally05.json` の `orders`）は変えない。部品を足すなら置き場所を赤枠のページに書いて見せる
- 絵の直し方: **描く前に**変える場所を赤枠の絵（今の絵・赤枠・印なしの 3 枚、4 方向）で Artifact に見せ、依頼者の指示を受けてから描く。描く前に確認の道具・書き出し・テストを流さない。描いたら部品を単体で顔と並べて見せ、OK をもらってから組んだ絵へ進む。複数の直しは 1 つずつ。描いた後は前後と差分を赤枠で見せ、変えた画素の数を書く。**見せる前に、拡大した絵を自分で見て、顔と食い違う所を直す**。「戻して」は `git revert`
- 新しい色見本は描く前に `probe_colors.py --candidate … --against …` で、輪郭・肌 `skin_pale_*`・金 `metal_*`・盾の面・剣の刃 `blade_*`・互いの明中暗と測り、HARD 0 件にする。`--pairs` は使わない。剣・盾は武器の色なので、鎧の色を `weapon`・`blade` の種類にしない
- 確認の道具で落ちたら道具に従って絵を直す。例外（`exceptions`・`open_chars`）で通さない。道具の判定が変わる案は自分で決めず依頼者に聞く。重なり順で部品が隠れることは課題にしない
- 共有している部品は変えない: 剣 `equip/sword` はロランと共有。鎧・盾の面の色見本 `plate_*` はボルグ専用だが、盾の面 `shield_plate_*` も同じ色見本を指す。**鎧だけ暗くして盾の面を明るいまま残すかは、赤枠のページで案として見せる**（盾の面を黒に近い灰にすると、顔・全身絵の盾の明るい灰と食い違う）
- 一覧（設計の「直すこと」）に無い直し・質問を足さない。依頼者が赤枠を見て足すことはある
- 顔 `illust-asset-forge/characters/ally05/face.png` は変えない（前後で SHA-256 を比べる。今は `b1acb53b69fcbced7475325935ebc53bd4bf5a73db4176a2107b21197e38e307`）
- 書き出し 3 段・Bash の止まる書き方・コミット・PR・台帳の決まりは PR 3・PR 4 の計画と同じ（台帳は `.superpowers/sdd/2026-12-06-face-match-5-borg/progress.md`、写し先は `docs/superpowers/ledgers/2026-12-06-face-match-5-borg.md`）。push・PR・マージは依頼者が頼んだときだけ。PR の前に CodeRabbit の対象（`.coderabbit.yaml` のフィルタ後）の件数を数え、保留している課題の一覧を依頼者に見せて直す時期を聞く

## 前の PR で分かったこと（この PR に使う）

- 依頼者は赤枠のページを見て、形・長さ・位置を細かく直す。**描く前に、顔の何を写し、今の絵のどこを残すかを赤枠の文で言い切る**
- 部品は、組んだ絵から後処理で取らず、単品で完全に描く。外側の幅は芯に合わせる
- 髪・被り物の部品には `checks` の `head` を付ける（付けると目の検査が見る）
- 検査の中身（判定）は変えず、部品を直して通す
- 使わなくなった色は、ほかが使っていないことを確かめて palette から消す
- 全身絵と顔が食い違う所は顔を正にする（「顔に写る所は顔を正、写らない所は全身絵」）
- 進捗欄（HANDOVER の `## 進捗`）には、PR を開いた・マージしたことを書かない
- SPEC のボルグの節に「顔に合わせた見直し（2026-12）」を足す

## 調べてある事実（2026-12-06）

- 今の絵（`build/sheets/ally05_preview.png`）: 明るい青灰の鎧に金の縁、青い襟、丸い短髪の赤茶、先のとがった明るい灰の盾に金の縁、銀の剣
- 顔（`face.png`）: 後ろへ逆立つ尖った赤茶の髪、無精髭、高く立った黒に近い襟、黒に近い濃い灰の鎧。髪の色は今の `auburn_*` で合っている
- 全身絵（`source/fullbody.png`）: 鎧は**明るい灰に金**（顔と食い違う。顔を正にする）、盾は明るい灰に金の縁と炎の紋、剣は大剣。盾・剣は今の絵のまま触らない
- 芯 24 枚（`body/ally05/`）に襟の行・すね当て・耳（横向き）がある。芯の金は `d` `e` `f`。鎧は 4 方向の `base` 1 枚ずつ
- 髭は 32px で描けない細部（設計「やらないこと」）
- ボルグの色見本: `auburn_*`（髪）、`plate_*`（鎧・盾の面）、`metal_*`（金）。`plate_*` は鎧・盾の面の両方を指すので、鎧だけ変えるには用途の色か色見本を分ける

## Review Focus

1. 鎧を黒に近い灰にすると、輪郭（黒）・服の青・剣の刃と区別できない。→ Task 2 で測り HARD 0 件。`check_colors`・`ground_check` が通る
2. 逆立つ毛先を背丈 26px の上限で描くと、頭頂が切れる・目の検査に落ちる。→ `height_check`・`head_cover_check`・`eye_check` が通る
3. 高い襟が首の行・髪と重なって顔が潰れる。→ 4 方向を赤枠で見せ、`body_check`・`part_outline` が通る
4. 色見本を分けた結果、盾の面や敵・ロランの絵が変わる。→ `git status assets/images` が `ally05-map.png`（と合意した盾の面）だけ

---

### Task 1: 準備

- [ ] **Step 1:** `feat/face-match-borg` にいること、`git log` の先頭がこの計画のコミットであることを確かめ、台帳 `.superpowers/sdd/2026-12-06-face-match-5-borg/progress.md` を作る。`Ruling:` に実装の進め方と「push・PR・マージは依頼者の合図を待つ」を書く。進め方（Native か、サブエージェント方式か）は依頼者が選ぶ
- [ ] **Step 2:** 現在の 24 コマ（`assets/unit/ally05/`）を scratchpad に写す（Task 5 の前後の差分に使う）。`face.png` の SHA-256 を台帳に書く

### Task 2: 変える場所を赤枠で見せる（描かない）

- [ ] **Step 1:** 顔と見比べて、変える所を短く書く: ①鎧の色（黒に近い濃い灰・金の縁。胸当て・肩当て・すね当ての金の扱い）②襟（高い黒い襟。鎧の部品か芯の首の行か。重なり順の置き場所）③髪（後ろへ逆立つ毛先。今の丸い短髪のどこを残すか。26px の上限の中で描ける数）。盾の面の色を鎧に合わせるか残すか
- [ ] **Step 2:** 色の候補（黒に近い灰の 3 段）を顔の画素から測り、`probe_colors.py` で Global Constraints の相手と測る。HARD・WARN と直した値を台帳に書く。色見本を分ける場合の名前（ボルグ専用 `plate_*` の分け方）も案に書く
- [ ] **Step 3:** 4 方向の、今の絵・変える場所の赤枠・印なしの 3 枚と、顔と、色の候補の見本、部品を足すときの重なり順の置き場所を 1 枚の HTML にして Artifact で見せる。全身絵の明るい灰の鎧は顔と食い違うので顔を正にする旨を書く。**依頼者の指示を待つ**

### Task 3: 髪を描く

**Files:** `assets/part/hair/ally05/hair_ally05_{down,up,left,right}_base.txt`（右向きは左向きの左右反転。明暗の W と Z は入れ替え）

- [ ] **Step 1:** 4 方向を単体で描き、顔と並べて評価（毛先の向き・長さ・輪郭・色）し、拡大して自分で見てから、単体の HTML を Artifact で見せ、依頼者の OK を待つ。直すときは、描く前に赤枠で見せる
- [ ] **Step 2:** OK が出たら、正面を組んで見せる（`.venv/bin/python tools/compose.py compose/ally05.json --frames down_base --out <scratchpad>/cand`）

### Task 4: 鎧（色・襟）を描く

**Files:** `assets/part/cloth/ally05/cloth_ally05_*_base.txt`、`palette/swatches.json`・`palette/uses/unit.json`（色見本を足す・分けるとき）、芯 `body/ally05/`（襟を芯に描くとき。24 コマ全部）

- [ ] **Step 1:** 色 → 襟の順に、1 つずつ。各部品は 4 方向を単体で描き、顔と並べて評価し、拡大して自分で見てから、単体の HTML を Artifact で見せ、依頼者の OK を待って次へ進む。芯を変えるなら、歩き・攻撃のコマで脚と足元が変わらないことを確かめる
- [ ] **Step 2:** 全部の OK が出たら、正面を組んで見せる

### Task 5: 組む・確かめる・書き出す

- [ ] **Step 1:** 24 コマを組み、次が全部通ること: `compose.py compose/ally05.json --check`、`unit_rules.py checks/ally05.json`（`order_check`・`still_check`・`height_check`・`part_outline`・`head_cover_check`・`fist_check`・`weapon_check` など）、`check_colors.py`、`validate.py`、`ground_check.py ../ground-tiles.json`
- [ ] **Step 2:** 書き出し 3 段（`export.build()` → `enemy_build.py --all` → `export.export(...)`）の後、`git status --short assets/images` が `ally05-map.png`（と合意した分）だけ。前後の差分の赤枠（変えた画素の数）と、動きの再生ページ（リポジトリ直下で `python3 tools/anim-page.py` を使う。引数のファイル名は存在を確かめる）を Artifact で見せる
- [ ] **Step 3:** 使わなくなった色を、ほかが使っていないことを確かめて palette から消す。SPEC・ISSUES を直してコミット `feat: ボルグの鎧・襟・髪を顔に合わせる`

### Task 6: 確かめ・引き継ぎ・最終レビュー

- [ ] **Step 1:** `npm run build`、forge の unittest、`npm run unit-view`（`free -m` の available を見てから）、背景で `npm test` を 1 回。`face.png` の SHA-256 が前と同じ
- [ ] **Step 2:** HANDOVER の `## 進捗` を直し（次は PR 6 ロランの計画を書くところから）、台帳を写してコミット
- [ ] **Step 3:** ブランチ全体を最終レビューに出し、指摘は自分で絵を見て判断してから、重要な指摘と Minor を直す（絵が変わるものは見せてから）。push・PR は依頼者が頼んだときだけ。PR の前に保留している課題の一覧を見せて、直す時期を聞く
