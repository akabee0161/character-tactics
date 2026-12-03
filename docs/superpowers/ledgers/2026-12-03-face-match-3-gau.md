# SDD ledger — plan: docs/superpowers/plans/2026-12-03-face-match-3-gau.md
Pre-flight: Task 2 produces head_gau/ornament_gau と orders; Task 4 consumes (部品を描き直す). 衝突なし。
Task 1: Ruling: Native（私が全 Task を実装し最後に最終レビューのエージェント）。絵を変える Task 3・4 は依頼者の指示を待って進む（連続実行しない）。push・PR・マージは依頼者の合図を待つ — 依頼者の決まり — 代償: 待ち時間
Task 1: complete (HANDOVER 進捗を PR 3 に直してコミット)
Task 2: Ruling: 芯からフード(efpMN)・赤い飾り(ijk)を切り出し、向きごと base の 1 枚（全 6 コマで同じ）を部品に。穴になった芯の頭は enemy_male の頭（skin_ruddy→skin_pale）で、フード・飾りの下に隠れる所だけ埋めた。組んだ 24 コマは前と画素まで同じ（differing 0/24）、compose --check 0、validate・body_check・height_check ok。part_outline だけ 3 画素落ちる（left (17,9)(16,13)・right (14,9)。元の絵でフードが肌に輪郭なしで接している所。輪郭を足すと絵が変わる）。計画どおり Task 2 ではコミットせず、Task 4 でフードを描き直すときに閉じる。作業ツリーに残す（scratchpad gau_cut/fill/close.py）— 代償: Task 4 まで 1 コミットにならない
Task 2: Ruling: 赤い飾りをフードより手前（orders: CORE, head_gau, ornament_gau）にした（計画は ornament→head）。元の絵はフードの下の輪郭の位置に赤い画素があり、飾りを奥にすると輪郭が赤を隠して絵が変わるため — 代償: なし（飾りは Task 4 で消す）
Task 3: Step 1〜3 完了。色の候補（測定済み、HARD・WARN 0）: フード・外套 明 #8fd3cb/中 #5aa9a8/暗 #3b7186、襟 #cbc4d9（青灰色 #b9c3cf・#d6dde6・#a3afbf は短剣の刃 blade_base/blade_hi に近く WARN/HARD だったので紫寄りの灰色に）。赤枠ページを Artifact で見せて指示待ち（Task 2 は未コミットのまま）
Task 2〜5: complete（依頼者の指示「全て案で一度作る」で赤枠への指示なしに描いた。フード・外套と襟・赤い飾りを消す、を 4 方向。unit_rules 0・validate 0・compose --check 0・check_colors は杖の敵 2 体のみ・ground_check ok・forge unittest 824 OK。git status assets/images は gau-map.png のみ。face.png 変更なし。SPEC にガウの節を追加。hair_red_* はテストが使うので palette に残す、hood_* 4 色は削除。コミット済み）
Final: 最終レビュー（エージェント）。重要 1 件=背面で短剣の刃がフード・外套の奥に隠れ輪郭の細い線が残る。Ruling: 重なり順で隠れた結果で、承認済みの順は変えない（CLAUDE.md「隠れることを課題にしない」）— 代償: 背面で刃が見えない。
Final: fixed SPEC「この2体」→「ロランだけ」、unit_config.py のコメント（hood_hi・ガウ）。forge unittest 824 OK。
Final: minor (deferred): 右向き base の x13〜14・y14〜15 にフードの暗い画素（開口の縁）。意図どおりの縁として残す。
npm test: 全部通った（vitest、71s）。npm run build・unit-view（gau-map OK）も通った。
