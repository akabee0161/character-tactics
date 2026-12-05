# 工程 4 の PR 4: ガルムを新しい顔に合わせる Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ガルム（`garum`、48px のボス）のマップの絵を顔に合わせる: ①兜の形（前に尖った面頬・縦の切れ込み・後ろへ伸びる角）②色（黒に近い灰に赤い筋）③尖った肩当て。肌は顔に写っていないので触らない。

**Architecture:** ガルムは最初から部品で組んである（芯 `body/garum/` 24 枚・兜 `head/garum/`・鎧 `cloth/garum/`・拳 `fist/garum/`・盾 `equip/shield/shield_garum_*`・大剣 `equip/greatsword/`）。切り出しの作業は要らない。変える場所を赤枠で見せ、依頼者の指示を受けてから、兜 → 鎧（色・肩）の順に 1 つずつ単体で描いて見せ、組む。色は今の青と赤紫の左右の塗り分け（`helm_blue_*`・`helm_rose_*`・`armor_blue_*`・`armor_rose_*`）をやめ、黒に近い灰と赤の筋にする。手本は、同じ 48px の決まり（SPEC「48px のコマの比率」）と、ガウ（PR 3。被り物と服の描き直しの手順）。

**Tech Stack:** Python 3（`pixel-asset-forge/.venv`）、TypeScript のゲーム（`npm test`・`npm run build`）。

**Spec:** `docs/superpowers/specs/2026-12-02-unit-art-face-match-design.md`（「直すこと」のガルムの行、「1 人ずつの進め方」、人ごとの注意のガルム）。前の PR の計画は `docs/superpowers/plans/2026-12-03-face-match-3-gau.md`

## Global Constraints

- PR 3（ガウ）は PR #79 で develop にマージ済み。develop（94494a5）から `feat/face-match-garum` を切ってある（HANDOVER の進捗の直しを develop に push 済み）
- 部品・設定の名前は今のまま（`head_garum`・`cloth_garum`）。ガルムは仲間でないので ID の付け替えは別の計画
- 48px の決まり: 足元 y=46、背丈 36〜39、頭の行 5〜22・胴 23〜37・脚 38〜47（SPEC「48px のコマの比率」。確認の道具が `tools/unit_scale.py` からこの表を引く）
- 部品は完全な単品で描く。体＋拳だけで描き、腕の部品は作らない。被り物は全周を輪郭で閉じる。髪の部品は無い
- 承認された重なり順（`checks/garum.json` の `orders`）は変えない。部品を足すなら、置き場所を赤枠のページに書いて見せる
- 絵の直し方: **描く前に**変える場所を赤枠の絵（今の絵・赤枠・印なしの 3 枚、4 方向）で Artifact に見せ、依頼者の指示を受けてから描く。描く前に確認の道具・書き出し・テストを流さない。描いたら部品を単体で顔と並べて見せ、OK をもらってから組んだ絵へ進む。複数の直しは 1 つずつ。描いた後は前後と差分を赤枠で見せ、変えた画素の数を書く。**見せる前に、拡大した絵を自分で見て、顔と食い違う所を直す**。「戻して」は `git revert`
- 新しい色見本は描く前に `probe_colors.py --candidate … --against …` で、輪郭・拳の肌 `skin_fair_*`・盾の面と縁・大剣の刃と鍔・互いの明中暗と測り、HARD 0 件にする。`--pairs` は使わない。大剣・盾は武器の色なので、鎧・兜の色を `weapon`・`blade` の種類にしない
- 確認の道具で落ちたら道具に従って絵を直す。例外（`exceptions`・`open_chars`）で通さない。道具の判定が変わる案は自分で決めず依頼者に聞く。重なり順で部品が隠れることは課題にしない
- 共有している部品は変えない: 盾の用途の色（`shield_steel_*` など）はロランと共有している。盾の色を変えるときは、用途の色を分ける案を赤枠で見せる。ガルム専用なのは芯・兜・鎧・拳・盾のコマ・大剣の拳
- 一覧（設計の「直すこと」）に無い直し・質問を足さない。依頼者が赤枠を見て足すことはある
- 顔 `illust-asset-forge/characters/garum/face.png` は変えない（前後で SHA-256 を比べる。全身絵 `source/fullbody.png`（候補 7 番）は取り込み済み・顔は変わっていない）
- 書き出し 3 段・Bash の止まる書き方・メモリ・コミット・PR・台帳の決まりは PR 3 の計画と同じ（台帳は `.superpowers/sdd/2026-12-05-face-match-4-garum/progress.md`、写し先は `docs/superpowers/ledgers/2026-12-05-face-match-4-garum.md`）。push・PR・マージは依頼者が頼んだときだけ。PR の前に CodeRabbit の対象（`.coderabbit.yaml` のフィルタ後）の件数を数え、保留している課題の一覧を依頼者に見せて直す時期を聞く

## PR 3 で分かったこと（この PR に使う）

- 依頼者は赤枠のページを見て、形・長さ・位置を細かく直す。ガウは大きなフード・外套を作ったが「変。元の形で髪の色だけ」と取り下げられた。**描く前に、顔の何を写し、元の絵のどこを残すかを赤枠の文で言い切る**
- 部品は、組んだ絵から後処理で取らず、単品で完全に描く（ガウの外套は 3 回作り直した）。外側の幅は芯に合わせる
- 髪・被り物の部品には `checks` の `head` を付ける（付けると目の検査が見る）。ガルムの目は `null`（兜が顔を覆う）なので `head_garum` の `head: true` は今のまま
- 芯の頭に元の絵の残りがあれば、敵の素体にそろえて消す。ただし首の行の輪郭は `body_check` が要る。消す前に、組んだ絵が変わるかを向きごとに確かめる
- 検査の中身（判定）は変えず、部品を直して通す
- 使わなくなった色（`helm_blue_*`・`helm_rose_*`・`armor_blue_*`・`armor_rose_*`）は、敵が使っていないことを確かめて palette から消す（今は兜・鎧・芯のガルム専用。`validate.py` の note にも出る）
- 全身絵の採用の不一致（候補 7 番: 胸の飾りが六角でなく十字形、武器が剣でなく棒状）は、顔と食い違う所なので、ドット絵では顔を正にする
- 進捗欄（HANDOVER の `## 進捗`）には、PR を開いた・マージしたことを書かない
- SPEC にガルムの節（「ガルム（大剣と盾・48px のボス、顔に合わせた見直し）」）を足す。今は SPEC にガルムの節が無い（48px の比率の表と共有部品の記述があるだけ）

## 調べてある事実（2026-12-05）

- 芯 `body/garum/` は 24 枚（4 方向 × `base`・`idle2`・`walk_a`・`walk_b`・`atk_wind`・`atk_hit`）。芯の色は `armor_blue_*`・`armor_rose_*`・`skin_fair_*`・`clothes_dark_*`。鎧 `cloth/garum/` は 4 方向の `base` 1 枚ずつ（同じ色）。兜 `head/garum/` も 4 方向の `base` 1 枚ずつ（`helm_blue_*`・`helm_rose_*`・輪郭 `o`）。拳 `fist/garum/` は盾の手・剣の手
- 今の絵: 兜は四角い桶型にとさか、左右が青と赤紫の塗り分け、丸い肩。盾は灰色の面に赤い十字。大剣は銀。目は無い（`checks/garum.json` の `eyes` は全部 `null`）
- 顔（`illust-asset-forge/characters/garum/face.png`）: 前に尖った面頬（赤い縁・縦の切れ込み・赤い縦筋の口元）、後ろへ伸びる角（王冠状）、黒に近い灰の鎧に赤い筋、尖った肩当て、胸の赤い六角の飾り。顔に写るのは肩・胸の上まで
- 全身絵（候補 7 番、`source/fullbody.png`）: 顔と同じ兜、赤い尖った肩当て、胸の十字、大きな赤い盾、棒状の武器。腰から下の黒に近い灰の脚に赤い膝当て。設計では腰から下は今の絵のまま（案 A）だが、全身絵を採ったので反映するかは未決。依頼者が決める（Task 2 の赤枠のページに、反映する場合の案を並べる）
- ガルムを使うテスト: `src/engine/enemy-looks.test.ts`。絵のコマ数は変えない

## Review Focus

1. 兜の角・尖った面頬が 48px のコマの上端（y0）や端で切れる。→ Task 5 で `height_check`（背丈 36〜39）・`unit_check`・`weapon_check`（コマの端 0 か 47）が通る
2. 肩を尖らせると、左右・背面で盾・大剣・拳と重なって形が崩れる（重なり順で隠れるのは課題にしない）。→ Task 5 で 24 コマを再生ページに並べ、`order_check`・`fist_check`・`weapon_check` が通る
3. 黒に近い灰の鎧が輪郭（黒）や大剣の刃・盾の面と近く、区別できない。→ Task 2 で色の候補を測り、HARD 0 件。`ground_check` も通る
4. 兜の部品を変えて、歩き・攻撃のコマで頭がずれる（芯の頭の行と部品の位置の不一致）。→ Task 5 の `still_check`・`body_check`・`head_cover_check` が通る
5. ガルムと共有の盾の用途の色を直して、ロランの絵が変わる。→ Task 5 で `git status assets/images` が `garum-map.png` だけ

---

### Task 1: 準備

- [ ] **Step 1:** `feat/face-match-garum` にいること、`git log` の先頭が全身絵の取り込み（2b3007c）と、その下が HANDOVER の進捗の直し（94494a5）であることを確かめ、台帳 `.superpowers/sdd/2026-12-05-face-match-4-garum/progress.md` を作る。`Ruling:` に実装の進め方と「push・PR・マージは依頼者の合図を待つ」を書く。進め方（Native か、サブエージェント方式か）は依頼者が選ぶ
- [ ] **Step 2:** 現在の 24 コマ（`assets/unit/garum/`）を scratchpad に写す（Task 5 の前後の差分に使う）

### Task 2: 変える場所を赤枠で見せる（描かない）

**Files:** scratchpad の HTML だけ（コミットしない）

- [ ] **Step 1:** 顔と見比べて、変える所を短く書く: ①兜（面頬・縦の切れ込み・後ろへ伸びる角。今の桶型のどこを残し、どこを変えるか。48px で描ける数）②色（黒に近い灰・赤い筋。左右の塗り分けをやめる。兜・鎧・芯のどれを変えるか）③肩（尖らせる範囲。鎧の部品か芯か。芯なら 24 コマ全部）。肩・胸の飾り（顔の赤い六角）を描くか
- [ ] **Step 2:** 色の候補（黒に近い灰の 3 段・赤の筋の 3 段）を顔の画素から測り、`probe_colors.py` で Global Constraints の相手と測る。HARD・WARN と直した値を台帳に書く。既にある色（`cloak_dark_*`・`rose_*`）で足りるなら新しい色は足さない
- [ ] **Step 3:** 4 方向の、今の絵・変える場所の赤枠・印なしの 3 枚と、顔と、色の候補の見本、部品を足すときの重なり順の置き場所を 1 枚の HTML にして Artifact で見せる。全身絵（候補 7 番）の、腰から下・盾・武器を今の絵に反映するかを、同じページに案として並べる（決めない）。**依頼者の指示を待つ**

### Task 3: 兜を描く

**Files:**
- Modify: `pixel-asset-forge/assets/part/head/garum/head_garum_{down,up,left,right}_base.txt`（48x48）、`pixel-asset-forge/palette/swatches.json`・`palette/uses/unit.json`（新しい色を足すときだけ）

- [ ] **Step 1:** 4 方向を単体で描き、顔と並べて評価（形・輪郭・色）し、拡大して自分で見てから、単体の HTML を Artifact で見せ、依頼者の OK を待つ。直すときは、描く前に赤枠で見せる
- [ ] **Step 2:** OK が出たら、正面を組んで見せる（`compose.py compose/garum.json --frames down_base --out <scratchpad>/cand`）

### Task 4: 鎧（色・肩）を描く

**Files:**
- Modify: `pixel-asset-forge/assets/part/cloth/garum/cloth_garum_{down,up,left,right}_base.txt`、必要なら `pixel-asset-forge/assets/part/body/garum/core_*.txt`（24 枚。肩・色が芯にあるとき）、`palette/`（色の追加・削除）

- [ ] **Step 1:** 色（黒に近い灰・赤い筋）→ 肩の順に、1 つずつ。各部品は 4 方向を単体で描き、顔と並べて評価し、拡大して自分で見てから、単体の HTML を Artifact で見せ、依頼者の OK を待って次へ進む。芯を変えるなら、歩き・攻撃のコマで脚と足元が変わらないことを確かめる
- [ ] **Step 2:** 全部の OK が出たら、正面を組んで見せる

### Task 5: 組む・確かめる・書き出す

**Files:**
- Modify: `pixel-asset-forge/assets/unit/garum/`（24 コマ）、`assets/images/garum-map.png`、`pixel-asset-forge/types/unit/SPEC.md`（ガルムの節を足す）、`pixel-asset-forge/ISSUES.md`（ガルムの部品に関わる行があれば直す・消す）

- [ ] **Step 1:** 24 コマを組み、次が全部通ること
  - `.venv/bin/python tools/validate.py` → 終了コード 0
  - `.venv/bin/python tools/check_colors.py` → hard failure は `ISSUES.md` 記録済みの杖の敵 2 体だけ
  - `.venv/bin/python tools/unit_rules.py checks/garum.json` → 終了コード 0（例外なし）
  - `.venv/bin/python tools/compose.py compose/garum.json --check` → 終了コード 0
  - `.venv/bin/python tools/sheet.py sheets/garum.txt` → 足元がそろう
  - `.venv/bin/python tools/ground_check.py ../ground-tiles.json` → 通る
- [ ] **Step 2:** 書き出し 3 段（`export.build()` → `enemy_build.py --all` → `export.export(...)`）の後、`git status --short assets/images` が `garum-map.png` だけ。前後の差分の赤枠（変えた画素の数）と、動きの再生ページ（リポジトリ直下で `python3 tools/anim-page.py assets/enemies/garum.json out/anim/garum.html`）を Artifact で見せる
- [ ] **Step 3:** 使わなくなった色を、敵が使っていないことを確かめて palette から消す。SPEC・ISSUES を直してコミット `feat: ガルムの兜・色・肩を顔に合わせる`

### Task 6: 確かめ・引き継ぎ・最終レビュー

- [ ] **Step 1:** `npm run build`、forge の unittest、`npm run unit-view`（`free -m` の available を見てから）、背景で `npm test` を 1 回。`face.png` の SHA-256 が前と同じ（32576cfe…）
- [ ] **Step 2:** HANDOVER の `## 進捗` を直し（次は PR 5 ボルグの計画を書くところから）、台帳を写してコミット
- [ ] **Step 3:** ブランチ全体を最終レビューに出し、指摘は自分で絵を見て判断してから、重要な指摘と Minor を直す（絵が変わるものは見せてから）。push・PR は依頼者が頼んだときだけ。PR の前に保留している課題の一覧を見せて、直す時期を聞く
