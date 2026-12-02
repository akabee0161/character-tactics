# 全員分のユニットのドット絵（旗と翼）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 旗のノエル（ally08・女・ツインテール）と、翼のピコ（ally11・男の子）のマップの絵を、新しい顔と全身絵から部品で組む本番の絵にする。

**Architecture:** 槍の 2 人（`docs/superpowers/plans/2026-11-25-unit-art-all-1.md` 系の `compose/ally15.json`・`checks/ally15.json`）と、杖のミスト（`checks/mist.json`）が手本。ノエルは女性の槍（ミラ ally15）の構成の槍を「旗の棒」に替え、旗の布を別の部品（種類 `cloth`）として棒の先に付ける。ピコは武器を持たず、拳 2 つと翼の部品（種類 `cloth`、体の奥・手前に置く）で組む。1 体ずつ CP0〜CP4 を進め、ノエルを CP4 まで終えてからピコに入る。

**Tech Stack:** Python 3.14（`pixel-asset-forge/.venv`）、TypeScript のゲーム（`npm test`・`npm run build`）。

**Spec:** `docs/superpowers/specs/2026-11-24-unit-art-all-design.md`（設計書の PR 6。前の計画は `docs/superpowers/plans/2026-11-26-unit-art-all-3.md`、並行する PR 5 の計画は `feat/unit-art-shield` の `2026-11-27-unit-art-all-4.md`）

## Global Constraints

- 部品・設定の名前にキャラクターの名前を使わず、ゲームの ID（`ally08`・`ally11`）を使う。コメント 1 行目にもキャラクターの名前を書かない
- 部品は完全な単品で描く。体＋拳だけで描き、腕の部品は作らない。髪は隠れる所も含めた完全な形で 1 本描く。被り物は髪より大きく描き全周を輪郭で閉じる。承認された重なり順は、依頼者が頼まない限り変えない
- 絵の直し方（依頼者 2026-11-27）: ①参考（全身絵・顔）と見比べて足す・変える所を短く書く ②部品を単体で描き、参考・形・輪郭・色で評価する ③単体を Artifact で見せてから組んだ絵へ進む ④複数の直しは 1 つずつ。見せた後の直しは、描く前に変える場所を赤枠（今・赤枠・印なしの 3 枚）で見せる
- 新しいユニットの CP0〜CP4 は止まらず進めて結果を Artifact で見せる（依頼者 2026-11-25）
- 確認の道具で落ちたら道具に従って絵を直す。例外（`exceptions`・`open_chars`）で通さない。`ISSUES.md` 記録済みの原因なら絵を変えず記録する
- **道具の判定が変わる案は自分で決めず保留する**: 部品の種類を足す、「歩きで動いてよい所」を広げる、`still_check` の対象を変える、例外で通す。必要になったら、道具を変えずに収まる形で完成させ、最後の確認事項に「何が要るか・なぜ・案」を書く
- 色見本は描く前に `probe_colors.py` で、輪郭・肌・隣の色・持ち物の色に加え、**同じ色見本の中どうし（明・中・暗の組）**も測り、HARD 0 件にする（盾の 2 人で髪の中と暗を測り忘れて `check_colors` が落ちた）
- `illust-asset-forge/src/` と `UPSTREAM.md` は変えない。`python -m artgen.export` は実行しない。ヘッドレスブラウザは自分のポート（9333）で `systemd-run --user --scope -p MemoryMax=…` を付けて起動する。`npm run balance` は流さない（依頼者の指示）
- 絵を直したら `assets/images` への書き出し（README の 3 段: `export.build()` → `enemy_build.py --all`（数分。背景で流す）→ `export.export()`）まで。そのあと `git status assets/images` で、変わった PNG が対象のユニットだけであること
- `npm test` は最後に 1 回だけ、背景で流して末尾を読む（2 コア・メモリ 1.9GB。元の作業ツリーで別セッションが流していることがある）
- コミットは Conventional Commits + 日本語。push・PR は依頼者が頼んだときだけ。PR は develop 向けで `.github/pull_request_template.md` の 5 項目、PR の前に CodeRabbit の対象が 100 ファイル以下か数える
- 進捗台帳は `.superpowers/sdd/2026-11-27-unit-art-all-5/progress.md`（判断は `Ruling:` 行に「何を・なぜ・間違いのときの代償」）。終えたら `docs/superpowers/ledgers/2026-11-27-unit-art-all-5.md` に写す。push の前と区切りごとに HANDOVER.md の `## 進捗` を直す

## 範囲外

- 翼を歩き（walk のコマ）で羽ばたかせること。`still_check` は歩きのコマで部品が base と違うと落とす。判定を変える案なので、保留して確認事項に書く（下の Ruling 案 R1）
- PR 5（盾）、主人公 4 人の ID 付け替え、`npm run balance`、`attack` のコマ数の変更（両者とも 3 コマ・6fps のまま。`assets/units/ally08.json`・`ally11.json` は変えない）
- ピコの飛行（`flying: true`）の影・浮き上がりの表現（ゲーム側の描画）

## 決めてあること

依頼者が決めたこと（2026-11-25）: ノエルの旗は棒だけ `weapon`・布は `cloth`、攻撃は槍のように突く。ピコの翼は羽ばたかせる（ただし歩きで動かすのは `still_check` の判定が変わるので道具を直す前に確認）、翼の色は既存の `cloth`、攻撃は素手の拳。以下は Claude の判断（台帳に `Ruling:` で書く）:

- R1 翼: 待機の 2 コマ目（`moves: true`）と攻撃のコマで羽ばたく。歩き 4 コマは翼を base のまま固定する（道具の範囲）。歩きでも羽ばたかせるなら `still_check` の対象を変える必要があり、最後に依頼者へ確認する
- R2 ノエル: 芯は女性の素体の複製（`body/ally15/` をひな形に色替え）。棒は `equip/spear/ally15/` の形と位置の複製で穂先を無くし、先端に小さな飾り（`weapon` の色）。棒は種類 `weapon` だけで塗り、`parts` の役割は `moves: true` のみ（ミストの杖と同じ。`weapon: true` にすると `blade` の文字が要る）。握る拳 `fist/ally08/` は `fist/ally15/` の写し、空き手も写し
- R3 旗の布 `cloth/ally08/flag_ally08_<dir>_<状態>`: 棒の先端に付き、体から離れる側へたなびく（down は左、up は右、left は後ろ＝右、right は後ろ＝左）。種類 `cloth` の色で塗り、全周を輪郭で閉じる。棒と一緒に動く部品なので `moves: true`（待機 2・攻撃で棒の動きに付く。歩きは base 固定）。布は棒の手前に置く
- R4 ピコ: 芯は男性の素体の複製を、背丈 24px（子ども）で作る（`body/ally07/` の色替え）。拳は 2 つ。左手 `fist_l` は `fist/ally07/free_hand_*`（攻撃の 2 コマを持つ 2x2）の写し、右手 `fist_r` は左手の左右反転（down・up は同じ向きを反転、left は right の反転、right は left の反転）。攻撃は左手の拳が上がる 3 コマ。右手は base の位置のまま
- R5 翼 `cloth/ally11/wing_ally11_<dir>_<状態>`: 1 つの部品（種類 `cloth`、全周を輪郭で閉じる）。down は体の奥（体の後ろから左右へ広がる）、up は体の手前（背中を覆う）、left・right は奥に 1 枚（体の後ろへ上がる側面）。髪 `hair/ally11/` は完全な形で 1 本（短い水色の髪。耳は髪の形で避ける）、服 `cloth/ally11/cloth_ally11_*`（水色の上着・生成りの襟・金の留め具・茶の帯）
- R6 顔と全身絵の食い違いは顔を正にして決める。ノエル: 顔は青緑の髪・青緑の目・白い花の髪飾り・首の青緑のチョーカー（金の留め金）、全身絵は青緑のワンピース・白いフリル・赤いリボン・白い袖口・青緑の靴。ピコ: 顔は水色の短髪・青い目・生成りの大きな襟に金の留め具・水色の上着、全身絵は水色の半袖の上着・濃い青のズボン・紺と金の靴・青い大きな翼（外が青、内側が白）。全身絵の頭上の鳥は元の絵から消してある

## Review Focus

1. ノエルの旗の布が、体・髪（ツインテール）・棒の拳と重なって、旗か髪か分からなくなる。→ Task 2 Step 4 で 4 方向を `contact_sheet.py` でミラ・リュカと並べて見せ、旗の布の色を髪の青緑と測って離す（`probe_colors.py` の HARD・WARN 0 件）
2. 旗の布が攻撃で棒の先端からはみ出す・棒とつながらない。→ 全 16 コマで布が棒の先端の飾りに接すること（`weapon_mirror`・`part_outline`・`order_check` が通る。目で 16 コマを再生ページに並べる）
3. 旗の布が待機 2 で棒から外れる（`still_check`: `moves` でない部品が idle2 で動くと落ちる）。→ `flag_ally08` と棒と拳に `moves: true`、`unit_rules` の `still_check` が ok
4. ピコの翼が羽ばたいたとき、翼が体を貫く・左右で非対称・歩きで揺れる。→ 歩き 4 コマで翼の画素が base と同じ（`still_check`）、`down` は左右対称、翼の輪郭が `part_outline` を通る。待機 2・攻撃で翼の差の画素数を台帳に書き再生ページで見せる
5. ピコの顔・髪の外形が、背丈 24px に対して翼に埋もれる（子どもの小ささ）。→ `height_check` が 24 で通る。翼の頂点が頭頂より上に出てもよいが、コマの外（y<0）に出ない。`unit_check`・`sheet.py` で足元がそろう
6. 共有する部品が 1 バイトでも変わる（槍の `equip/spear/ally15`・`fist/ally15`・`fist/ally07`・ミストの杖）。→ Task 2 Step 7 で `git diff --stat -- pixel-asset-forge/assets/part/equip pixel-asset-forge/assets/part/fist/ally15 pixel-asset-forge/assets/part/fist/ally07` が新しいフォルダ以外 0 件、`git status assets/images` が対象の 1 枚だけ

---

### Task 1: 準備と計画のコミット

**Files:** `docs/superpowers/plans/2026-11-27-unit-art-all-5.md`、HANDOVER.md（進捗だけ）

**Interfaces:**
- Produces: ブランチ `feat/unit-art-flag-wing`（develop c5f2eae から、作業ツリー `character-tactics-flagwing`）。台帳 `.superpowers/sdd/2026-11-27-unit-art-all-5/progress.md`

- [x] **Step 1:** worktree を作り、`node_modules`・`.venv` を ln -s で共有した（`.git/info/exclude` に追加済み）。台帳を作り、`Ruling:` に「別セッションが PR 5 を作業中のため worktree（`~/.claude/rules/git-workflow.md` の例外）」「Native 実装」「push・PR・マージは依頼者の合図を待つ」「道具の判定が変わる案は保留」を書く
- [ ] **Step 2:** コミット `docs: 旗と翼の計画を書く`。HANDOVER の `## 進捗` を PR 6 の実装に進めて直す

### Task 2: ノエル（ally08、旗・女・ツインテール・青緑のワンピース）のマップの絵

**Files:**
- Create: `pixel-asset-forge/assets/part/body/ally08/`（`body/ally15/` の 24 コマの複製を色替え）、`hair/ally08/`（青緑のツインテール。前の部品 `hair_ally08`（前髪・顔の横・髪飾り）と後ろの部品 `hair_ally08_back`、完全な形）、`cloth/ally08/cloth_ally08_<dir>_base`（ワンピースの胸・襟・赤いリボン・白い帯の 1 つの部品。スカートと靴は芯）、`cloth/ally08/flag_ally08_<dir>_{base,idle2,atk_wind,atk_hit}`（旗の布 16 枚）、`equip/flag_staff/ally08/`（`equip/spear/ally15/` の形・位置の複製で穂先を飾りに替えた 16 枚）、`fist/ally08/`（`fist/ally15/` の複製を色替え。棒の拳 16 枚と空き手 16 枚）、`compose/ally08.json`、`checks/ally08.json`、`sheets/ally08.txt`、`assets/unit/ally08/`（24 コマ）
- Modify: `sprites.json`（`"sheets/ally08.png": "ally08-map.png"`）、`assets/images/ally08-map.png`、`palette/`（色見本・用途の色）、`types/unit/SPEC.md`（ノエルの節）、`CLAUDE.md`（`compose.py compose/ally08.json --check` の 1 行）
- 手本: `compose/ally15.json`・`checks/ally15.json`（女性の槍。長い髪の前後の置き方）、`checks/mist.json`（`weapon: true` を使わない棒）

**Interfaces:**
- Consumes: 旗の布の部品の名前は `flag_ally08`、棒は `flag_staff`、棒の拳は `flag_hand`、空き手は `free_hand`（`checks/ally08.json` の部品名。ファイル名の `_<向き>_` より前）
- Produces: `compose/ally08.json`（24 コマ。コマ名は `compose/ally15.json` と同じ）、`checks/ally08.json`（部品名 `eye_E0`・`cloth_ally08`・`flag_ally08`・`hair_ally08`・`hair_ally08_back`・`flag_staff`・`flag_hand`・`free_hand`・`CORE`）

- [ ] **Step 1（CP0）:** 顔・全身絵の食い違い（Ruling R6）を台帳に `Ruling:` で書き、設定シートの HTML（入力・決めたこと・部品の分解・色と測った相手・CP1 の軸・動きの方針）を Artifact で見せる。新しい色見本（髪 `hair`・ワンピース `cloth`・旗の布 `cloth`・リボン `ornament`・棒と飾り `weapon`・肌は `skin_fair`）は、描く前に `probe_colors.py` で、輪郭・肌・互いの明中暗、髪と旗の布の組、槍の柄（`spear_*`）と測る（Review Focus 1）
- [ ] **Step 2（CP1）:** ツインテールの髪、旗の布の大きさ・形、棒の先の飾りを、単体で 4 方向描く。単体を `tools/unit_picker.py` のページに並べ、参考との合致・輪郭・色で評価して Artifact で見せる。旗の布の案は 3 つの大きさ（Claude が選び台帳に書く）
- [ ] **Step 3（CP2）:** `compose/ally08.json`・`checks/ally08.json` を先に作って落ちるのを見る。`.venv/bin/python tools/compose.py compose/ally08.json --frames down_base --out <scratchpad>/cand` で正面を組み、`.venv/bin/python tools/unit_rules.py checks/ally08.json` が終了コード 0 になってから Artifact で見せる
- [ ] **Step 4（CP3）:** 残り 3 方向を組み、`tools/contact_sheet.py` でミラ・リュカと並べて見せる（Review Focus 1）
- [ ] **Step 5（CP4）:** 待機・歩き・攻撃の 24 コマを組む。`sheets/ally08.txt`（`sheets/ally15.txt` の写し）。次が全部通ること
  - `.venv/bin/python tools/validate.py` → 終了コード 0
  - `.venv/bin/python tools/check_colors.py` → hard failure は ISSUES 記録済みの杖の敵 2 体だけ
  - `.venv/bin/python tools/unit_rules.py checks/ally08.json` → 終了コード 0（例外は無い）
  - `.venv/bin/python tools/compose.py compose/ally08.json --check` → 終了コード 0
  - `.venv/bin/python tools/sheet.py sheets/ally08.txt` → 足元がそろう

  通ったら README の 3 段で `../assets/images` へ書き出し、リポジトリ直下で `python3 tools/anim-page.py assets/units/ally08.json out/anim/ally08.html` を流し、HTML を Artifact で見せる（Review Focus 2）
- [ ] **Step 6:** Review Focus 6 のコマンドと `git status --short assets/images`（`ally08-map.png` だけ）
- [ ] **Step 7:** SPEC にノエルの節（部品・重なり順・色・決めたこと）を足し、CLAUDE.md に 1 行足す。コミット `feat: ノエルのマップの絵を部品で組む`

### Task 3: ピコ（ally11、翼・男の子・水色の短髪・素手）のマップの絵

**Files（Task 2 と同じ形で `ally08` を `ally11` に読み替える）:**
- Create: `assets/part/body/ally11/`（`body/ally07/` の複製を色替え。上着の水色・ズボンの濃い青・靴の紺と金）、`hair/ally11/hair_ally11_<dir>_base`、`cloth/ally11/cloth_ally11_<dir>_base`（水色の上着の襟と留め具・帯）、`cloth/ally11/wing_ally11_<dir>_{base,idle2,atk_wind,atk_hit}`（翼 16 枚。歩きは base を使う）、`fist/ally11/fist_l_*`（`fist/ally07/free_hand_*` の写し）と `fist/ally11/fist_r_*`（左右反転の写し。16 枚ずつ）、`compose/ally11.json`、`checks/ally11.json`、`sheets/ally11.txt`、`assets/unit/ally11/`（24 コマ）
- Modify: `sprites.json`、`assets/images/ally11-map.png`、`palette/`、SPEC（ピコの節）、CLAUDE.md（コマンド 1 行）
- 手本: `compose/ally07.json`・`checks/ally07.json`（男性の槍から槍と槍の拳を外す）、ユナ・セラの `cloth` の重ね方

**Interfaces:**
- Consumes: Task 2 の台帳の書き方
- Produces: `checks/ally11.json`（部品名 `eye_E0`・`cloth_ally11`・`wing_ally11`・`hair_ally11`・`fist_l`・`fist_r`・`CORE`。`items` は空）。`wing_ally11` は `moves: true`

- [ ] **Step 1（CP0）:** 顔と全身絵の食い違い（R6）を台帳に書き、設定シートを Artifact で見せる。色見本（髪 `hair`・上着 `cloth`・翼の外と内 `cloth`・金 `metal` に近い留め具・肌）は描く前に測る（髪と翼の外が同じ水色系なので、互いの明中暗の組を必ず測る。Review Focus 4）
- [ ] **Step 2（CP1）:** 髪（完全な形）、翼（4 方向 × 広げた・たたんだの 2 状態）を単体で描き、`unit_picker.py` のページで見せる。翼の案は 3 つの大きさ
- [ ] **Step 3〜4（CP2・CP3）:** Task 2 の Step 3〜4 と同じ（`ally08` を `ally11` に）。CP3 はリュカ・ユナと並べる
- [ ] **Step 5（CP4）:** 24 コマ（待機 2・歩き 4・攻撃 3 の各向き）。待機 2 と攻撃で翼が動く。歩き 4 コマは翼を base と同じにする。Task 2 Step 5 と同じ 5 本の検査。再生ページで、翼の差の画素数を台帳に書く（Review Focus 4・5）
- [ ] **Step 6〜7:** Task 2 の Step 6〜7 と同じ（変わる PNG は `ally11-map.png` だけ。コミット `feat: ピコのマップの絵を部品で組む`）

### Task 4: 引き継ぎ・台帳・最終レビュー

**Files:** Modify: `HANDOVER.md`。Create: `docs/superpowers/ledgers/2026-11-27-unit-art-all-5.md`

- [ ] **Step 1:** HANDOVER の `## 進捗` を直す（旗と翼が済んだ。次は工程 4）。「工程 2・3 の結果」にノエル・ピコの判断（食い違いの決め方・旗の布・翼の動かし方・R1 の保留）を足す
- [ ] **Step 2:** 台帳を写してコミット `docs: 旗と翼を終えた引き継ぎと台帳`
- [ ] **Step 3:** `npm run build` と、背景で `npm test` を 1 回流して末尾を読む。ブランチ全体を最終レビューに出し、重要な指摘と Minor を直す（絵が変わるものは単体→OK の順）。push・PR は依頼者が頼んだときだけ
