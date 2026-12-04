# SDD ledger — plan: docs/superpowers/plans/2026-12-03-face-match-3-gau.md
Pre-flight: Task 2 produces head_gau/ornament_gau と orders; Task 4 consumes (部品を描き直す). 衝突なし。
Task 1: Ruling: Native（私が全 Task を実装し最後に最終レビューのエージェント）。絵を変える Task 3・4 は依頼者の指示を待って進む（連続実行しない）。push・PR・マージは依頼者の合図を待つ — 依頼者の決まり — 代償: 待ち時間
Task 1: complete (HANDOVER 進捗を PR 3 に直してコミット)
Task 2: Ruling: 芯からフード(efpMN)・赤い飾り(ijk)を切り出し、向きごと base の 1 枚（全 6 コマで同じ）を部品に。穴になった芯の頭は enemy_male の頭（skin_ruddy→skin_pale）で、フード・飾りの下に隠れる所だけ埋めた。組んだ 24 コマは前と画素まで同じ（differing 0/24）、compose --check 0、validate・body_check・height_check ok。part_outline だけ 3 画素落ちる（left (17,9)(16,13)・right (14,9)。元の絵でフードが肌に輪郭なしで接している所。輪郭を足すと絵が変わる）。計画どおり Task 2 ではコミットせず、Task 4 でフードを描き直すときに閉じる。作業ツリーに残す（scratchpad gau_cut/fill/close.py）— 代償: Task 4 まで 1 コミットにならない
Task 2: Ruling: 赤い飾りをフードより手前（orders: CORE, head_gau, ornament_gau）にした（計画は ornament→head）。元の絵はフードの下の輪郭の位置に赤い画素があり、飾りを奥にすると輪郭が赤を隠して絵が変わるため — 代償: なし（飾りは Task 4 で消す）
Task 3: Step 1〜3 完了。色の候補（測定済み、HARD・WARN 0）: フード・外套 明 #8fd3cb/中 #5aa9a8/暗 #3b7186、襟 #cbc4d9（青灰色 #b9c3cf・#d6dde6・#a3afbf は短剣の刃 blade_base/blade_hi に近く WARN/HARD だったので紫寄りの灰色に）。赤枠ページを Artifact で見せて指示待ち（Task 2 は未コミットのまま）
Task 2〜5: complete（依頼者の指示「全て案で一度作る」で赤枠への指示なしに描いた。フード・外套と襟・赤い飾りを消す、を 4 方向。unit_rules 0・validate 0・compose --check 0・check_colors は杖の敵 2 体のみ・ground_check ok・forge unittest 824 OK。git status assets/images は gau-map.png のみ。face.png 変更なし。SPEC にガウの節を追加。hair_red_* はテストが使うので palette に残す、hood_* 4 色は削除。コミット済み）
Final: Ruling: 依頼者が完成品を見て「変。フードは元の形で、髪の色だけ変えるぐらい」と指示（2026-12-03）。大きなフード・外套と襟を取り下げ、元の頭巾の形（芯から切り出した 1 枚）を青緑 hood_seafoam_* に替え、赤い飾りを消した。外套・襟は描かない（服は元の紺）。開いていた輪郭 7 画素は輪郭の画素にした — 代償: 顔の大きなフード・外套には寄せていない
Final: Ruling: 依頼者の指示（2026-12-03）「髪の色だけ変える」は、目の横の赤い髪（hair_red_*。元の ijk の画素）を顔の薄い青緑にすること。頭巾は元の形・青緑のまま。赤い髪の部品を hair/gau（正面・左・右）として作り直し、色は hair_mint_*（frost_mint_* 明 #e6f8f0・中 #bfe8d6・暗 #7db5a2。暗 #8fc2b0 はフードの明と WARN だったので直した）。順はフードの手前。取り下げ後の「赤い飾りを消す」は誤読だった — 代償: 顔の前髪全体は描かない（元の赤い髪の画素だけ）
unit_rules 0・compose --check 0・validate 0・forge unittest 824 OK・unit-view gau OK・assets/images は gau-map.png のみ。
Final: Ruling: ガウの全身絵を作り、候補 8 枚を顔と見比べて不一致を表にして見せた（完全一致 0 枚。2 番・6 番が 3 件で最少）。依頼者が 2 番を採用（2026-12-03）。標準の手順として illust-asset-forge/CLAUDE.md に記録（df6169f・ceda973）。取り込みで face.png の SHA-256 は前後で同じ（6e0f4eec…、source/face.png daea4bf2…）。characters/gau/source/fullbody.png を追加 — 全身絵の 2 番の不一致は、襟が白いシャツ・編み紐が無い・オレンジの房や金の飾り（耳が長い・表情は薄い微笑み）。ドット絵への反映は未定
Final: Ruling: 依頼者の指示（2026-12-03）「服も変えます」。採用した全身絵（2 番）に合わせ、服を描き直した。案を赤枠のページで見せ、依頼者が「ないです」と答えたので描いた（外套と襟 cloth/gau・目 eye/gau・芯の服の色=胴着/ズボン/靴）。外套は左右・背面で、前の絵で短剣が見えていた画素を抜いた（weapon_check left の長さが外套で隠れて落ちたため）。目の部品を分けたので checks の eyes を消した — 代償: 全身絵のオレンジの房・裾の長さ・袖は描かない。
unit_rules 0・compose --check 0・validate 0・check_colors（杖の敵 2 体のみ）・ground_check ok・forge unittest 824 OK・unit-view gau OK・assets/images は gau-map.png のみ。
Final: Ruling: 依頼者の指示（2026-12-04）で、胴着とベルトを外套の部品 cloth/gau にまとめ、芯の胴（y15〜21）を下地の紺に戻した。ズボンと靴は芯に残す（腰から下が向きごとに 3 通りで、他の仲間も脚と靴を芯に持つ。依頼者との確認で、芯は素体の複製に描き込むものと分かった）。部品の境の輪郭を足したため、組んだ絵が変わったのは正面 6 画素（ベルトの下の輪郭 y22）と右向き 2〜7 画素（前の絵との比較。合計 55）— 代償: ベルトの下に暗い線が入る。
unit_rules 0・compose --check 0・validate 0・check_colors（杖の敵 2 体のみ）・ground_check ok・forge unittest 824 OK・unit-view gau OK。
Final: Ruling: 依頼者の指摘（2026-12-04）「全身絵の外套は身体にぴったり。今は大きいマント」で、外套をタイトにした（赤枠の案に指示なし「一旦進めてください」）。胴 y18 以降の外側を 1 画素ずつ削って x9〜22、裾を y27→y25、前の開きを正面 6→4 画素・左右 1 画素狭めた。胴着・ベルトは今の組んだ絵から取り直した。左右・背面は短剣が見えていた画素を外套から抜く決まりを保つ — 代償: ズボンの腿が見える。
unit_rules 0・compose --check 0・validate 0・check_colors（杖の敵 2 体のみ）・ground_check ok・forge unittest 824 OK・unit-view gau OK。
