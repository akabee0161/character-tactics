# 工程 4 の PR 1: 13 人の肌を白い肌にする Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 主人公 4 人・ボルグ・仲間 8 人（計 13 人）のマップの絵の肌と拳を、顔に合わせて白い肌（用途の色 `skin_pale_*`、色見本 `pale_*`）にする。敵・ガルム・素体の肌は変えない。

**Architecture:** 色だけの直しで、形は 1 画素も変えない。部品の `# map:` 行が書く色の名前を `skin_fair_*`・`skin_ruddy_*` から `skin_pale_*` に書き換える。ガウとロランの拳は敵 11 体と同じファイルなので、先に敵の分を `fist/enemy_male/` へ写して `compose/` を付け替え、敵の絵が画素まで変わらないことを確かめてから書き換える。

**Tech Stack:** Python 3（`pixel-asset-forge/.venv`）、TypeScript のゲーム（`npm test`・`npm run build`）。

**Spec:** `docs/superpowers/specs/2026-12-02-unit-art-face-match-design.md`（「肌（PR 1）」と「共有している部品」）

## Global Constraints

- 対象は 13 人だけ: `roran`・`ines`・`gau`・`mist`・`ally05`・`ally07`・`ally08`・`ally09`・`ally11`・`ally12`・`ally13`・`ally14`・`ally15`。`ally06`・`ally10` は済んでいる。ガルムの拳 `fist/garum`・素体 `types/unit/base/`・敵は変えない
- 形を変えない（グリッドの文字は 1 つも変えず、`# map:` 行の色の名前だけを書き換える）。重なり順・`checks/*.json` の `orders` は変えない
- 確認の道具で落ちたら道具に従って絵を直す。例外（`exceptions`・`open_chars`）で通さない。直すのは肌でなく相手の色（そのユニット専用の色見本）にし、`Ruling:` に書く
- 新しい色見本（白い肌の濃の段など）は、足す前に `probe_colors.py --candidate … --against …` で測る。`--pairs` は使わない（`#` を捨てる既知の不具合）
- 顔 `illust-asset-forge/characters/*/face.png` は変えない。作業の前後で SHA-256 を比べる
- Claude Code の Bash では、`python3 -` のヒアドキュメント・変数展開した実行ファイル名・`git checkout <ref> -- <path>`・変数入りの `rm -rf` が止まる。スクリプトは Write で scratchpad に作り、リテラルのパスで実行する
- 書き出しは 3 段（`pixel-asset-forge/` で ①`.venv/bin/python -c "import sys; sys.path.insert(0,'tools'); import export; raise SystemExit(export.build())"` ②`.venv/bin/python tools/enemy_build.py --all`（数分。背景で）③`.venv/bin/python -c "import sys; sys.path.insert(0,'tools'); from pathlib import Path; import export; export.export(Path('../sprites.json'), Path('../assets/images'))"`）
- メモリは合計約 1.9GB。`npm test` は最後に 1 回だけ背景で流し、`npm run unit-view` の前に `free -m` の available を見る（約 900MB 要る。README「ユニットの絵を確かめる」の CHROME と `systemd-run -p MemoryMax=900M`）
- コミットは Conventional Commits + 日本語。push・PR・マージは依頼者が頼んだときだけ。PR は develop 向けで `.github/pull_request_template.md` の 5 項目。PR の前に CodeRabbit の対象（`.coderabbit.yaml` のフィルタ後）の件数を数え、保留している課題の一覧を依頼者に見せて直す時期を聞く
- 進捗台帳は `.superpowers/sdd/2026-12-02-face-match-1-skin/progress.md`（判断は `Ruling:` 行に「何を・なぜ・間違いのときの代償」）。終えたら `docs/superpowers/ledgers/2026-12-02-face-match-1-skin.md` に写す。push の前に HANDOVER.md の `## 進捗` を直す（日付・ブランチ名・PR は書かない）

## 調べてある事実（2026-12-02）

13 人の部品で肌の色を使うもの（`compose/*.json` から部品を集め、`# map:` の全行を読んだ）:

| 部品 | 使う色 | ほかの使い手 |
|---|---|---|
| `body/{ally05,07,08,09,11,12,13,14,15,mist}` | `skin_fair_{hi,base,shadow}` | なし |
| `body/ines` | `skin_fair_{base,shadow}` | なし |
| `body/gau` | `skin_ruddy_{hi,base,shadow}` | なし |
| `body/roran` | `skin_ruddy_{hi,base,shadow,deep}`（`deep` は 24 枚） | なし |
| `fist/{ally05,07,08,09,11,13,14,15,mist}` | `skin_fair_*` | なし |
| `fist/ines` | `skin_fair_*` | ユナ ally12（対象内） |
| `fist/gau`（`dagger_hand_*`・`free_hand_*`） | `skin_ruddy_*` | 敵 9 体: axe-bandit・axe-horn・dagger-bandit・dagger-horn・dagger-knight・dagger-thug・shield-dagger-knight・spear-knight・spear-thug |
| `fist/roran`（`shield_hand_*` を敵が使う） | `skin_ruddy_*` | 敵 2 体: shield-dagger-knight・shield-spear-knight |

- 白い肌は `pale_hi #fff0e8`・`pale_base #f6d6c6`・`pale_shadow #d8a592` の 3 段で、濃の段が無い。用途の色は `skin_pale_{hi,base,shadow}`（`palette/uses/unit.json`、種類 `skin`）
- 敵の `enemy/<id>.json` の `recolor` は肌を替えていない。`compose/*.json` は手で書いたもので、道具が生成しない
- `fist/enemy_male/` には `axe_hand_*`・`spear_hand_*` だけがあり、`dagger_hand_*`・`free_hand_*`・`shield_hand_*` は無い（名前がぶつからない）
- 道具の判定は色の種類（`skin`）で読むので、色の名前を替えても `checks/*.json` は変わらない。`pixel-asset-forge/CLAUDE.md` の `weapon_check.py` の実行例が `skin_ruddy_*` を書いている（ガウ）

## Review Focus

1. 敵の拳まで白くなる（共有ファイルの書き換え漏れ）。→ Task 2 で敵 11 体の書き出し PNG が付け替えの前後で画素まで同じことを確かめ、Task 3 の後にも `git status assets/images` に敵の PNG が出ないこと
2. ロランの芯の `skin_ruddy_deep`（24 枚）を書き換え忘れる・別の段に寄せて陰が消える。→ Task 3 Step 1 で濃の段を決め、Step 3 の検査で `skin_ruddy`・`skin_fair` が 13 人の部品に 0 件
3. 白い肌が隣の色と区別できなくなる（ボルグの明るい鎧 `plate_*`、バルドのシャツ `shirt_linen_*`、イネスの黄の服の明など）。→ Task 3 Step 1 で、13 人の絵で肌に接する色を `probe_colors.py` で測り、`check_colors.py` が新しい hard failure を出さない
4. 形が変わる（グリッドの文字を誤って置換する）。→ Task 3 Step 3 で、13 人の `assets/unit/<id>/` の各コマの不透明の画素の位置が前後で同じ（色だけ違う）
5. ガルムの拳が変わる。→ `git status assets/images` に `garum-map.png` が出ない

---

### Task 1: 準備（済み）

- [x] 設計書と、この計画・PR 2 の計画を `feat/face-match-skin` にコミットした。HANDOVER の `## 進捗` を工程 4 の実装計画に直した

### Task 2: 敵の拳を `fist/enemy_male/` に写して付け替える（見た目は変えない）

**Files:**
- Create: `pixel-asset-forge/assets/part/fist/enemy_male/dagger_hand_*`・`free_hand_*`（`fist/gau/` の同名 32 枚の写し）、`shield_hand_*`（`fist/roran/shield_hand_*` 16 枚の写し）
- Modify: `pixel-asset-forge/compose/{axe-bandit,axe-horn,dagger-bandit,dagger-horn,dagger-knight,dagger-thug,shield-dagger-knight,spear-knight,spear-thug,shield-spear-knight}.json`（11 体のうち、ファイルは 10。shield-dagger-knight は両方を使う）、`pixel-asset-forge/types/unit/SPEC.md`（「短剣の持ち方」の「ガウの短剣と拳の部品をそのまま使い回す」と「武器を描くときの決まり」の「空き手の拳（男性はガウの `free_hand_*`）」を、写しが `fist/enemy_male/` にあると直す）

**Interfaces:**
- Produces: 敵の compose は `assets/part/fist/enemy_male/{dagger_hand,free_hand,shield_hand}_<dir>_<状態>.txt` を読む。`fist/gau`・`fist/roran` を読むのは `compose/gau.json`・`compose/roran.json` だけになる

- [ ] **Step 1:** 写す前に、敵 11 体の今の書き出し（`build/sheets/<id>.png` か `assets/images/` の該当 PNG）を scratchpad に写しておく
- [ ] **Step 2:** 写しのファイルを作る（中身は同じ。1 行目のコメントは「敵の男性の拳（ガウの短剣の拳の写し）」のように、キャラクターの名前でなく出どころを書く）。10 個の compose の `fist/gau/`・`fist/roran/` を `fist/enemy_male/` に付け替える
- [ ] **Step 3:** 確かめる: `grep -l 'fist/gau/\|fist/roran/' compose/*.json` が `gau.json`・`roran.json` だけ。`compose.py compose/<id>.json --check` が 11 体とも終了コード 0。11 体の `unit_rules.py checks/<id>.json` が終了コード 0。書き出し 3 段の後、11 体の PNG が Step 1 の写しと画素まで同じで、`git status assets/images` が空
- [ ] **Step 4:** コミット `refactor: 敵の拳をガウ・ロランの拳から分けて fist/enemy_male に写す`

### Task 3: 13 人の肌を `skin_pale_*` に書き換える

**Files:**
- Modify: 上の表の `body/*`・`fist/*` の対象の部品（`# map:` 行だけ）、`pixel-asset-forge/palette/uses/unit.json`（`note` を使い手に合わせる。濃の段を足すならここと `palette/swatches.json`）、`pixel-asset-forge/assets/unit/<13 人>/`（組み直し）、`assets/images/<13 人>-map.png`、`pixel-asset-forge/types/unit/SPEC.md`（各ユニットの節の肌の記述）、`pixel-asset-forge/CLAUDE.md`（`weapon_check.py` の実行例の `--hand`）

**Interfaces:**
- Consumes: Task 2 の付け替え（`fist/gau`・`fist/roran` を読むのはガウとロランだけ）
- Produces: 13 人の部品は肌に `skin_pale_{hi,base,shadow}`（必要なら `skin_pale_deep`）だけを使う。`skin_fair_*` は素体・ガルムの拳、`skin_ruddy_*` は敵だけが使う

- [ ] **Step 1: 測る。** 13 人の書き出し済みの絵で、肌の画素に上下左右で接する色（輪郭を除く）を集め、`pale_*` の各段と `probe_colors.py --candidate <pale の値> --against <接する色…>` で測る。HARD が出た組は、相手の色（そのユニット専用の色見本）を直す案を決めて台帳に書く。ロランの `skin_ruddy_deep` の画素の位置を見て、`pale_shadow` に寄せるか、濃の段 `pale_deep`／`skin_pale_deep`（種類 `skin`）を足すかを決める（足すなら値を `pale_shadow`・輪郭・接する色と測り、HARD 0 件）。決めたことを `Ruling:` に書く
- [ ] **Step 2: 書き換える。** 前の書き出しの PNG（13 人分）を scratchpad に写す。対象の部品の `# map:` 行の `skin_fair_X`・`skin_ruddy_X` を `skin_pale_X` に置き換える（文字の割り当てはそのまま。グリッドの行は触らない）。置換はスクリプト（Write で作る）で、`# map:` で始まる行だけに当てる
- [ ] **Step 3: 確かめる。** 次が全部通ること
  - 13 人の部品（compose から集める）に `skin_fair_`・`skin_ruddy_` が 0 件。`fist/garum`・敵の部品・`types/unit/base/` の `# map:` は前と同じ（`git diff --stat` に出ない）
  - `.venv/bin/python tools/validate.py` → 終了コード 0
  - `.venv/bin/python tools/check_colors.py` → hard failure は `ISSUES.md` 記録済みの杖の敵 2 体だけ（新しいものが出たら Step 1 の案で相手の色を直す）
  - 13 人の `compose.py compose/<id>.json --check` と `unit_rules.py checks/<id>.json` → 終了コード 0
  - `.venv/bin/python tools/ground_check.py ../ground-tiles.json`（先に `build/` を作る）→ 通る
  - 書き出し 3 段の後、`git status --short assets/images` が 13 人の PNG だけ。各 PNG で、不透明の画素の位置が Step 2 の写しと同じ（色だけ違う。Review Focus 4）
- [ ] **Step 4: 見せる。** 13 人の前後（待機の 4 方向、前・後を並べる）と、顔（`illust-asset-forge/characters/<id>/face.png`）を並べた HTML を Artifact で依頼者に見せる。依頼者の OK を待つ
- [ ] **Step 5:** `palette/uses/unit.json` の `note` を直す（`skin_pale_*` は 13 人と ally06・ally10、`skin_fair_*` は素体・ガルムの拳、`skin_ruddy_*` は敵）。SPEC の各ユニットの節の `skin_fair_*`・`skin_ruddy` の記述を `skin_pale_*` に直し、「部品で組む規約」か「色の決まり」に「仲間・主人公の肌は顔に合わせて白い肌 `skin_pale_*`（2026-12-02 依頼者）」を 1 行足す。CLAUDE.md の実行例の `--hand` を `skin_pale_hi,skin_pale_base,skin_pale_shadow` にする
- [ ] **Step 6:** コミット `feat: 主人公・ボルグ・仲間の肌を顔に合わせて白い肌にする`

### Task 4: 確かめ・引き継ぎ・最終レビュー

**Files:** Modify: `HANDOVER.md`。Create: `docs/superpowers/ledgers/2026-12-02-face-match-1-skin.md`

- [ ] **Step 1:** `npm run build`、forge の `.venv/bin/python -m unittest discover -s tests`（今 824 件）、`npm run unit-view`（メモリを確かめてから）、背景で `npm test` を 1 回流して末尾を読む。顔 `face.png` の SHA-256 が作業前と同じ
- [ ] **Step 2:** HANDOVER の `## 進捗` を直す（工程 4 の PR 1 が済んだ。次は PR 2 イネス）。台帳を写してコミット `docs: 肌の PR の引き継ぎと台帳`
- [ ] **Step 3:** ブランチ全体を最終レビューに出し、重要な指摘と Minor を直す（絵が変わるものは見せてから）。push・PR は依頼者が頼んだときだけ。PR の前に保留している課題の一覧を見せて、直す時期を聞く
