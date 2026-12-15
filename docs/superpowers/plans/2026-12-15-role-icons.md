# クラスアイコンの見直し Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 仮の絵のまま残っている味方のクラスアイコン 6 枚を、forge の写しで 32px の item として描き、ゲームに書き出す。敵の 3 枚は味方の絵を使い回す。

**Architecture:** 絵は `pixel-asset-forge/assets/item/<name>.txt`（`# type: item`・`# size: 32x32`）に描き、ルートの `sprites.json` に `item/<name>.png → role-*.png` を足して `export` で `assets/images/` へ書き出す。コードの変更は forge の `item_check.py` の一般化と、ゲーム側の大きさのテストだけ。

**Tech Stack:** pixel-asset-forge（Python 3.14・unittest）、TypeScript・Vitest

**Spec:** `docs/superpowers/specs/2026-12-15-role-icons-design.md`

## Global Constraints

- ブランチは `feat/role-icons`（origin/develop から）。push・PR は依頼者が言ったときだけ
- コミットは Conventional Commits + 日本語の要約
- アイコンは 32x32 の item。輪郭は全周 1px（`contour`）、色は `palette/uses/item.json`・`common.json` の用途の色。武器の色は武器専用の用途の色
- 描く前に候補のページ（元の部品・本番の 4 枚・32px の表示を並べる）を Artifact（PNG を data URI で埋め込んだ HTML）で見せ、依頼者が選ぶまで描き進めない
- 描いた後は、仮の絵との前後のページを見せ、承認前に書き出し・コミットをしない
- forge の確認の道具で落ちたら道具に従って絵を直し、完成品だけ見せる（`pixel-asset-forge/ISSUES.md` に記録済みの原因は例外として記録を添える）
- 本番の 4 枚（`role-tate`・`role-yumi`・`role-mahou`・`role-monomi`）は変えない
- `docs/superpowers/` の過去のログは直さない。正典は README.md・CLAUDE.md・forge の `types/item/SPEC.md`

## Review Focus

- `export` は forge の全アセットを描き直す。`role-*.png` 以外の `assets/images/` の PNG が変わっていないこと（書き出しのたびに `git status --short assets/images` で確かめる。Task 2 の Step 7 ほか）
- 同じ kind の敵の定義がそろっていること（`src/engine/enemy-looks.test.ts`）。敵の `role` は kind の全員を同じ PNG に向ける（Task 8）
- `sprites.role` が指す PNG が 32x32 でないと縮小されて描かれる。全員の `sprites.role` が 32x32 を指すことをテストで固める（Task 8）
- 32px で並べたとき、本番の 4 枚と色味・太さがかけ離れないこと。候補のページで必ず本番の 4 枚と並べる（Task 2〜7）
- 生成器から `ROLES` を消した後、`node tools/gen-placeholder-sprites.mjs role-kaifuku` は「知らない ID」で止まり、何も書かないこと（Task 8）

---

## 共通の手順（Task 2〜7 で使う。各タスクは「元」「名前」「書き出し先」と固有の注意だけを書く）

作業は `pixel-asset-forge/` で行う（`cd pixel-asset-forge`）。`<name>` は forge のファイル名、`<role>` は書き出し先。

- [ ] **A. 候補のページ**: 元の部品（各向きの `_base`）を `tools/render.py -o <scratchpad>` で描き、候補 2〜3 案（32x32 の item の下書き）を並べたページを作る。ページには、候補ごとの 4 倍の絵と 32px の絵、本番の 4 枚の 32px の絵を同じ行に並べる。Artifact で公開し、依頼者の選択を待つ
- [ ] **B. 描く**: 選ばれた案で `assets/item/<name>.txt` を書く。ヘッダーは `# type: item`・`# size: 32x32`・`# light: upper-left`・`# bg: transparent`・`# map: ...`。足りない用途の色は `palette/uses/item.json` に足す（色見本は元の部品の用途の色が指すものと同じにする）
- [ ] **C. 確かめる**: 次をすべて通す（落ちたら道具に従って絵を直す）
  - `.venv/bin/python tools/validate.py assets/item/<name>.txt` → `ok`
  - `.venv/bin/python tools/item_check.py assets/item/<name>.txt` → `ok`（Task 1 の `NOT_SYMMETRIC` に入る物は、既定の実行 `tools/item_check.py` で対象外になることを確かめる）
  - 刃のある物は `checks/items.json` に刃の文字を足し、`.venv/bin/python tools/tip_check.py --items checks/items.json` → 全部 ok
  - `.venv/bin/python tools/check_colors.py assets/item/<name>.txt` → 終了コード 0（警告は読んで判断する）
- [ ] **D. 前後のページ**: 仮の `../assets/images/<role>.png` と新しい絵を、4 倍と 32px で並べたページを Artifact で見せ、承認を待つ
- [ ] **E. 書き出す**: `../sprites.json` に `"item/<name>.png": "<role>.png"` を足し、README「ドット絵の作りかた」の 3 段の書き出しを流す
- [ ] **F. 変わったのが 1 枚だけか確かめる**: `git -C .. status --short assets/images` → ` M assets/images/<role>.png` の 1 行だけ。ほかが出たら書き出しの手順を疑い、その PNG は `git checkout` で戻して原因を調べる
- [ ] **G. コミット**: `git add assets/item/<name>.txt palette/uses/item.json checks/items.json ../sprites.json ../assets/images/<role>.png`（変えたものだけ）→ `git commit -m "feat: <日本語の要約>"`

---

### Task 1: 32px の item を確かめられるようにする

**Files:**
- Modify: `pixel-asset-forge/tools/item_check.py`
- Modify: `pixel-asset-forge/tests/test_item_check.py`
- Modify: `pixel-asset-forge/types/item/SPEC.md`（解像度の行）
- Modify: `pixel-asset-forge/UPSTREAM.md`（「forge に戻す候補」に 1 行）
- Modify: `HANDOVER.md`（`## 進捗` の欄をこの作業に替える。前の欄は経緯メモへ移す）

**Interfaces:**
- Produces: `asymmetric(grid) -> list[tuple[int, int]]` は N×N（N≥2 の正方形）を受け、軸 `x+y=N-1` で折り返す。`NOT_SYMMETRIC: set[str]`（既定の実行で対象外にする stem。今は `{"chest", "axe", "flag", "shield", "wing"}`。`FRONT_FACING` を改名して広げる）

- [ ] **Step 1: 失敗するテストを書く**（`tests/test_item_check.py`）
  - `test_32_square_symmetric_is_ok`: 32x32 で `(x, 31-x)`（x=2..29）だけ不透明 → `asymmetric` が `[]`
  - `test_32_square_reports_the_unfolded_pixel`: 上に `(5,5)` を足す → `[(5,5)]`（(26,26) が透明のため）
  - `test_non_square_is_an_input_error`: 既存の `16x8` のテストはそのまま
  - 既存の `test_square_but_not_16_is_an_input_error`（8x8）は「8x8 も正方形なので受ける」に書き換える: 8x8 で `(x, 7-x)` だけ → `[]`
  - `test_default_run_skips_not_symmetric`: `NOT_SYMMETRIC` が `{"chest", "axe", "flag", "shield", "wing"}` であること
- [ ] **Step 2: 失敗を確かめる**: `cd pixel-asset-forge && .venv/bin/python -m unittest tests.test_item_check -v` → 新しいテストが FAIL
- [ ] **Step 3: 実装する**: `SIZE` を消し、`n = grid.width` とする。正方形でなければ `ItemCheckError`（「正方形でない」）。出力の「軸 x+y=15」は `x+y={n-1}` にする。docstring の 16x16 の記述を「N×N（16px・32px）」に直す。`FRONT_FACING` → `NOT_SYMMETRIC`（コメント: 正面向きの物と、もともと形が対称でない物（斧の刃・旗・盾・羽））
- [ ] **Step 4: 通るのを確かめる**: `.venv/bin/python -m unittest discover -s tests` → OK。`.venv/bin/python tools/item_check.py` → `ok sword`・`ok bow`
- [ ] **Step 5: SPEC と UPSTREAM と進捗**: SPEC の冒頭を「ゲームの役割アイコン（32px で描き 32px で表示）」に、解像度の行を「16x16（chest・sword・bow）、32x32（役割アイコン）」に直す。UPSTREAM.md に「item_check を N×N に広げ、対称でない物を NOT_SYMMETRIC に入れた（2026-12-15）」を 1 行。HANDOVER の進捗の欄:

```markdown
## 進捗
作業: クラスアイコンの見直し
工程:
1. 道具の準備（完了）
2. 6 枚を描く（回復・槍・斧・守護・応援・飛行） ← 今ここ
3. 敵の使い回しと後片付け
段階: 実装（9 タスク中 1）
次にやること:
- 回復のアイコンの候補を依頼者に見せる
```

- [ ] **Step 6: コミット**: `git add pixel-asset-forge/tools/item_check.py pixel-asset-forge/tests/test_item_check.py pixel-asset-forge/types/item/SPEC.md pixel-asset-forge/UPSTREAM.md HANDOVER.md && git commit -m "feat: item の対称の確認を 32px のアイコンでも使えるようにする"`

### Task 2: 回復（role-kaifuku）

- 元: `assets/part/equip/staff_ally16`（ニナの杖。先は木の十字、柄は木の 3 段、手の上に金の帯・下に金の石突き。用途の色 `staff_rowan_*`・`staff_gold_base`）
- 名前: `cross_staff`　書き出し先: `role-kaifuku`
- 長い持ち物なので、剣・弓と同じく右上へ 45° の斜め置き・軸について対称（十字の腕は軸に直角）
- **この 1 枚で 32px の item の決まりを固める**: 余白（外接矩形）、軸の位置（`(x, 31-x)` の範囲）、太さ。決まったら Step G の前に `types/item/SPEC.md` に「32px の役割アイコン」の節を足し、同じコミットに入れる
- 候補のページには、色味の比較として本番の 4 枚と並べる（設計の「色は forge のパレット」の確認）
- [ ] 共通の手順 A〜G（G のメッセージ: `feat: 回復のクラスアイコンをニナの十字の杖で描く`）

### Task 3: 槍（role-yari）

- 元: `assets/part/equip/spear`（リュカ・ミラ。`checks/ally07.json` の `blade` は `st`）
- 名前: `spear`　書き出し先: `role-yari`
- 斜め置き・対称。穂先は刃なので `checks/items.json` に足し、先端の決まり 1〜5 に従う
- [ ] 共通の手順 A〜G（`feat: 槍のクラスアイコンを描く`）

### Task 4: 斧（role-ono）

- 元: `assets/part/equip/axe`（バルド。`checks/ally09.json` の `blade` は `st`）
- 名前: `axe`　書き出し先: `role-ono`
- 柄は斜め置き。刃は片側なので対称の確認の対象外（`NOT_SYMMETRIC`）。刃の文字は `checks/items.json` に足す
- [ ] 共通の手順 A〜G（`feat: 斧のクラスアイコンを描く`）

### Task 5: 守護（role-shugo）

- 元: `assets/part/equip/shield`（シオン。`checks/ally10.json`）
- 名前: `shield`　書き出し先: `role-shugo`
- 正面向き（`NOT_SYMMETRIC`）。刃なし
- [ ] 共通の手順 A〜G（`feat: 守護のクラスアイコンをシオンの盾で描く`）

### Task 6: 応援（role-ouen）

- 元: `assets/part/equip/flag_staff`（ノエル。`checks/ally08.json`）
- 名前: `flag`　書き出し先: `role-ouen`
- 竿は斜め置きでも縦でもよい（候補で見せる）。`NOT_SYMMETRIC`
- [ ] 共通の手順 A〜G（`feat: 応援のクラスアイコンをノエルの旗で描く`）

### Task 7: 飛行（role-hikou）

- 元: なし（ピコのマップの絵も仮）。依頼者の指示は「羽の絵」
- 名前: `wing`　書き出し先: `role-hikou`
- 候補は「羽根 1 枚」と「翼」の両方を出す。色は新しい用途の色（`item_feather_*` など）を、既存の色見本を指して足す。`NOT_SYMMETRIC`
- [ ] 共通の手順 A〜G（`feat: 飛行のクラスアイコンを羽で描く`）

### Task 8: 敵の使い回しと後片付け

**Files:**
- Modify: `assets/enemies/*.json`（`role-teki.png` → `role-tate.png`、`role-teki-yumi.png` → `role-yumi.png`、`role-teki-mahou.png` → `role-mahou.png`。`ally06-foe`・`ally08-foe` を含む）
- Delete: `assets/images/role-teki.png`・`role-teki-yumi.png`・`role-teki-mahou.png`
- Modify: `tools/gen-placeholder-sprites.mjs`（`ROLES` と、`ROLES` だけに使う処理を消す）
- Modify: `README.md`（規約の表の役割アイコン、259 行目の「規約より大きく」、「仮の絵の作り直し」、生成器の使い方の例 `role-yari`）
- Create: `src/engine/role-size.test.ts`

**Interfaces:**
- Consumes: Task 2〜7 の `assets/images/role-*.png`（32x32）

- [ ] **Step 1: 失敗するテストを書く**（`src/engine/role-size.test.ts`。PNG の幅・高さの読み方は `src/engine/sheet-size.test.ts` に合わせる）
  - `every role icon is 32x32`: `assets/units/*.json` と `assets/enemies/*.json` の `sprites.role` を集め、各 PNG の幅・高さが 32
  - `enemies do not use their own role icons`: `sprites.role` に `role-teki` で始まる名前が無い
- [ ] **Step 2: 失敗を確かめる**: `npx vitest run src/engine/role-size.test.ts` → 2 件目が FAIL（1 件目は Task 2〜7 が終わっていれば敵の 64px で FAIL）
- [ ] **Step 3: 敵の JSON を書き換え、PNG 3 枚を `git rm` する**
- [ ] **Step 4: 通るのを確かめる**: `npx vitest run src/engine/role-size.test.ts src/engine/enemy-looks.test.ts` → PASS
- [ ] **Step 5: 生成器から `ROLES` を消す**。確かめる: `node tools/gen-placeholder-sprites.mjs role-kaifuku` → 「知らない ID」で終了コード 1、`git status --short assets/images` が空
- [ ] **Step 6: README を直す**: 規約の表を `| 役割アイコン | 32px | 等倍 | ― |`、259 行目の文を消す、「仮の絵の作り直し」から `role-kaifuku` を消し例を `ally06` だけにする、作り方（forge の `assets/item/` に 32px で描き `sprites.json` で書き出す）を 1 文足す
- [ ] **Step 7: コミット**: `git commit -m "chore: 敵のクラスアイコンを味方の絵に替え、仮のアイコンの生成をやめる"`

### Task 9: 最終の確認

- [ ] `npm test` → 全部 PASS
- [ ] `npm run build` → 成功
- [ ] `pixel-asset-forge/.venv/bin/python -m unittest discover -s pixel-asset-forge/tests` → OK
- [ ] 13 枚の今のページ（最初に作った「クラスアイコン 13 枚の今」と同じ作り）を作り直して見せる
- [ ] 台帳 `.superpowers/sdd/2026-12-15-role-icons/progress.md` を `docs/superpowers/ledgers/2026-12-15-role-icons.md` に写す。HANDOVER の進捗を `段階: 完了` にし、次にやることを「依頼者の指示で push・PR（develop 宛）」にする
- [ ] コミット: `git commit -m "docs: クラスアイコンの見直しの台帳と進捗を残す"`
