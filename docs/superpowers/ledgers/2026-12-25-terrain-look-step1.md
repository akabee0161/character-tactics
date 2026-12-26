# SDD ledger — plan: docs/superpowers/plans/2026-12-25-terrain-look-step1.md

Pre-flight:
- T1→T3/T4: Terrain・oldTileImage・LegendEntry。一致。
- T2→T3: 画像名 ground-<名>.png / stand-<名>.png。一致。
- T3→T4: groundLayers/groundAt/hasNewArt。一致。
- T3→T5: Stand/standsOf。一致。
- 基準の撮影は develop（4e21ecfa）の worktree から取る。
Task 1: complete (commits 41ee4c0..4b8f3e5, tests: npx vitest run src/engine →    Duration  6.12s (transform 1.14s, setup 0ms, collect 2.42s, tests 758ms, environment 2ms, prepare 811ms))
Task 2: Ruling: 水のふちの形は grass_lt でなく、承認された見本が使った edge_current の形にした — 見本が合格の基準のため — 違えば water_{h,v,outer,inner} の描き直し
Task 2: Ruling: 下草の色見本 undergrowth_{base,hi,shadow} を足した（#2e6336/#428448/#21492a。probe で測った） — 見本は草に暗い緑を重ねた色で、今の色見本に無い — 違えば色の差し替え
Task 2: Ruling: 茂みの足もとの紫がかった影（cliff_shadow）は写したまま — 承認された見本と同じ見え方のため — 違えば bush の影の色を替える
Task 2: note: shore_mud_fresh_* の check_colors の warn 4 件は写した元と同じ（終了コード 0）
Task 2: complete (commits 4b8f3e5..a54465e, tests: npx vitest run src/engine →    Duration  5.85s (transform 1.06s, setup 0ms, collect 2.42s, tests 779ms, environment 2ms, prepare 770ms))
Task 3: Ruling: Layer に飾りのずれ dx/dy を足した — 承認された見本は下草のシダと草むらを ±2px ずらしていて、無いと格子に見えるため — 違えばずれを消す
Task 3: Ruling: 茂み 3 個（下が高い木の無い所）と 2 個（すぐ北が高い木）の置き場所は見本の並びを使い、ずれは計画の上限内にした — 見本が基準 — 違えば位置の調整
Task 3: complete (commits a54465e..3aa37f2, tests: npx vitest run src/render/terrain src/layers.test.ts →    Duration  3.14s (transform 240ms, setup 0ms, collect 848ms, tests 1.16s, environment 1ms, prepare 302ms))
Task 4: complete (commits 3aa37f2..328b229, tests: npx vitest run src/render →    Duration  5.53s (transform 1.01s, setup 0ms, collect 1.82s, tests 687ms, environment 3ms, prepare 899ms))
Task 5: Ruling: ゴールの輪と旗（drawVictoryMarker）は、明るいステージでも物より後に描く（計画は物の前） — 上の端の木に旗が隠れ、「旗は物より上」の決まりと見本に反するため。移動先の丸・つなぐ線・予告の丸は計画どおり下 — ゴールに立つ敵の体に旗が重なる（暗いステージの今の見え方と同じ）
Task 5: Ruling: drawStand に地図の大きさの引数を足した（切り抜きを毎回 clip せず、描く範囲を計算する） — 描く時間を増やさないため — 違えば clip に戻す
Task 5: complete (commits 328b229..bbbac36, tests: npx vitest run src/render →    Duration  9.67s (transform 1.46s, setup 0ms, collect 2.66s, tests 845ms, environment 4ms, prepare 2.20s))
Ruling: T6: 村のマス（今の絵、背景が草）の隣の道・砂利にも草のふちを重ねる。計画は村を null の地面とする — そのままだと道のふちが欠けるため — cost: ground-art の grassSide を外す
Task 6: complete (commits bbbac36..2761001, tests: npm test →    Duration  97.58s (transform 4.40s, setup 0ms, collect 35.11s, tests 21.56s, environment 44ms, prepare 12.79s))
Task 6 note: 速さ stage14 戦闘 drawBattle 300回 平均 develop 1.84-2.41ms → 今 0.80-0.94ms。20ステージ差0。前の地面は残らない。test:full 1859/1859、forge validate/check_colors/ground_check/unittest(829) OK
Final review: 別エージェントのレビュー（4e21ecfa..2761001c）。Critical 0・Important 2・Minor 5
Final: fixed ステージ 4 の村が高い木に隠れる — 「村の すぐ南には 高い木を 置かない」RED→GREEN
Final: fixed README の立つ物の寸法を実寸に直す（文書）
Final: fixed 新しい絵の欠けを起動時に確かめる — 「屋外の 地形は、地面と 立つ物の 絵が 欠けていたら 弾く」「起動時に 確かめる 絵の一覧に、使う絵が 全部 入っている」RED→GREEN
Final: fixed 正典と forge の文書の古い記述、paintGround の重複、飾りを Layer.deco で見分ける。test:full 1862/1862、build OK（de910a8d）
Final: Ruling: 村のすぐ南は茂みにする（計画は「北に人が立てない」なら高い木） — 村は訪ねる目的地 — cost: isTall の村の条件を外す
Final: Ruling: 明るいステージの移動先の丸・つなぐ線・予告の丸は木の下 — 計画の順番どおり — 木の脇の丸が欠けて見えうる
Final: Ruling: 跳ぶ技の途中のユニットは手前の木に隠れうる — 最前面は飛ぶユニットだけと計画が決めている — 一瞬隠れる
Final: Ruling: 高い木が斜め上のマスへ数 px かかる・岩が見本より大きい・新旧の絵の境目が直角・訪れた村が暗い四角 — 計画の範囲内か後の工程。岩の見た目は依頼者が画面で決める — 直しが要れば絵か位置の調整
Final: Ruling: 裏に回ったブラウザが描きためた canvas を失う場合は扱わない — 起きる環境を確かめられない — 起きれば地面が消える
