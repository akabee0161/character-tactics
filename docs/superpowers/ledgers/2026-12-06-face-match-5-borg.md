Task 1: complete (準備。前の 24 コマを scratchpad/before に写した。face.png の SHA-256 は b1acb53b69fcbced7475325935ebc53bd4bf5a73db4176a2107b21197e38e307)
Task 1: Ruling: 実装は Native（Claude が実装）。push・PR・マージは依頼者の合図を待つ
Task 2: Ruling: 依頼者の指示（2026-12-06）: 鎧の色以外は直さない。襟・髪の形は範囲から外す。「とりあえず Claude の案で」（色の案と盾の面は明るい灰のまま）
Task 2: 色の候補（測定済み。HARD 0＝自己比較のみ、WARN: #787890×plate_shadow dE8.3、#787890×stone_shadow dE7.8）: 明 #787890 / 中 #5c5c70 / 暗 #3c3c4e（顔の鎧の主な色は #606070）。赤枠ページを見せ、依頼者が「案通りでよい」（2026-12-06）
Task 3・4: 範囲外（髪・襟は直さない）。鎧の部品のファイルは変えず、色見本 armor_dark_* を足して armor_grey_* の向き先を替えた
Task 5: 確認 全部通った（validate・compose --check・unit_rules 19 項目・ground_check。check_colors の失敗 12 枚は staff-a-f・staff-b-f の up で、ISSUES 記録済みの原因）。書き出し 3 段の後 git status は assets/images/ally05-map.png だけ。変わった画素 412（12 コマ）
