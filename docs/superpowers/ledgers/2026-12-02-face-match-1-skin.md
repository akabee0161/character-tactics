# SDD ledger — plan: docs/superpowers/plans/2026-12-02-face-match-1-skin.md
Pre-flight: Task 2 produces fist/enemy_male/{dagger,free,shield}_hand; Task 3 consumes (fist/gau・fist/roran は gau/roran だけが読む). 衝突なし。
Task 1: complete (準備済み, 2cd6766..df2913c)
Task 2: complete (敵 10 ファイルの compose 付け替え。書き出し 3 段後に assets/images 147 枚が前と同じ、compose --check・unit_rules 全て 0)
Task 3: Ruling: ロランの skin_ruddy_deep（首の行 y15 だけ、24 枚）は白い肌の濃の段 pale_deep #a87565（用途 skin_pale_deep、種類 skin）を足して置き換える — pale_shadow に寄せると上の顎の影の行と同じ色になり首の区切りが消える。#a87565 は pale_shadow と dE 18.0（ruddy の shadow-deep 17.3 と同程度）、輪郭・服・髪・武器とも HARD 0 件 — 代償: 濃の見た目が好みでなければ色見本 1 つを替えるだけ。13 人の肌に接する色 67 種を skin_pale_{hi,base,shadow} と測り、HARD 0 件なので相手の色は直さない
Task 3 (途中): Step 1〜3 完了（部品 328 枚の # map: を書き換え・13 人を --force で組み直し・validate/compose --check/unit_rules 13 人 0・check_colors は前後とも 12 件落ち=杖の敵 2 体・ground_check ok・書き出し後 PNG は 13 人だけが変わり形の違い 0 画素・face.png の SHA-256 は前と同じ）。Step 4 の確認ページ https://claude.ai/artifact/Nk4aPr6XFfXC9Xyn4imUit を依頼者に見せ、OK 待ち。コミットは OK の後
Task 3: complete (依頼者が確認ページを OK、肌 13 人。commit 2 本目)
Task 4: complete (npm run build 0・forge unittest 824 件 OK・npm run unit-view 0（全シート OK）・npm test 58 ファイル 1376 件 passed・face.png 34 枚の SHA-256 は作業前と同じ)
Final: fixed README の敵の拳の記述（fist/gau・fist/roran を読むと書いていた 296・297・300 行）を fist/enemy_male の写しに直した — 文書のみ、テスト対象外
Final: fixed SPEC のミラ・ユナ・ボルグの skin_fair の記述と、skin_fair の使い手（ガルムの芯と拳）の note — 文書のみ
Final: Ruling: 最終レビュー（opus）の指摘 5（HANDOVER の段階の書式・台帳のパス）— 段階を「実装（7 タスク中 1）」にし、台帳を docs/superpowers/ledgers/ に写した — 代償: PR の数をタスクと数える書き方になる
Final: minor (deferred): なし
Final review: opus の別セッションのレビュー済み。Critical なし、Important 1 件・Minor 3 件を直した
