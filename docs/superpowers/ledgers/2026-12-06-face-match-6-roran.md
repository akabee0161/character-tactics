PR 6（ロラン）: 計画書は書かず、赤枠のページで範囲を合わせて進めた。ブランチは PR 5 と同じ feat/face-match-borg（依頼者の指示で最終レビューは PR 5・6 を合わせて 1 回）
Ruling: 範囲は髪の色とコート（ズボン含む）の色だけ（依頼者が Claude の進め方を承認、2026-12-06）。襟の形と髪の形（くせ毛）は、色を見てから要るかを決める。今は直さない
Ruling: ロランは髪・コートを芯（body/roran/）に持つ。髪 hair_ashblue_*・服 clothes_dark_* は敵と共有なので、芯 24 枚の色の名前を新しい用途の色 hair_smoke_*・clothes_bluegrey_*（色見本 smoke_hair_*・bluegrey_coat_*）に替えた。画素は変わらず、assets/unit/roran の 24 コマは compose --force で作り直した（map の行だけ変わる）
色（測定済み。HARD 0、WARN: 髪の明×刃の暗 dE8.6、髪の中×刃の暗 8.7、コートの中×刃の暗 6.2、コートの暗×髪の暗 9.2）: 髪 #7c7890 / #646072 / #48465a / #2c2a3a、コート #6c8ca0 / #587080 / #3f5262（顔の髪は #606070 前後の紫寄りの灰、襟は #587080 前後）
確認: validate・unit_rules 全項目・check_colors（失敗は staff-a-f・staff-b-f の背面だけ。記録済み）・ground_check・unit-view・npm test（1383 件）・forge の unittest（824 件）・build が通った。書き出しで変わったのは roran-map.png だけ。変わった画素 1756（12 コマ）
