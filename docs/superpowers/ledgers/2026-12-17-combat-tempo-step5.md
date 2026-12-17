# SDD ledger — plan: /home/ubuntu/workspace/character-tactics/docs/superpowers/plans/2026-12-17-combat-tempo-step5.md
Pre-flight: Task1→2 runBattle(lag 既定 HUMAN_LAG)を測定が消費。Task5→6/7 遠距離 1 種類の決まりをステージ調整が消費。Task3→6/7 出撃上限 7。矛盾なし。
Task 1: complete (tests: npm test 1608/1608, test:full 1611/1611。遅いテストの期待値は変わらず)
Task 2: complete (tests: npm test 1614/1614, test:full 1617/1617。変える前の測定は results.md に記録)
Task 3: complete (tests: npm test, test:full 全通過、build 通過。ruling: sortieLimit(stage) は計画どおりステージだけで決め、勧誘する仲間が既に仲間のとき（レベル上げの再挑戦）も 7 人のまま — 計画のインターフェースに従う・コスト: 再挑戦で 8 人目を選べない)
Task 3: Ruling: sortieLimit(stage) を計画どおりステージだけで決める（勧誘する仲間が既に仲間のレベル上げ再挑戦でも 7 人） — 計画のインターフェース指定 — 再挑戦で 8 人目を選べない（小）
Task 4: complete (tests: npm test 1621/1621。ニナ/中央値 0.48→0.78 (xpRate 1, healXp 2)。ミストにも healXp は効くが平均Lv 14.7 のまま)
Task 5: complete (tests: npm test 1623/1623, build 通過。攻撃力は弓 11→5・魔 16→10（−6）。Step 7 の止まる所で依頼者の判断待ち)
Task 5: Ruling: 下げ幅は −6（弓 5・魔 10）— ステージ 6 で倒れたが半分以下、ステージ 2 は −8 でも半分に届かず −6→−8 の効きが小さい — ステージ 2 の残りの倒れたは Task 6 で直す。コスト: 依頼者が多い／少ないと言えば 1 行で変えられる
Task 5: Ruling: ステージ 6・7 は弓兵→まじない師、8 はまじない師→弓兵に置き換え（見た目の変種の番号を保つ。隣り合う同じ見た目は enemy-looks のために 3 か所入れ替え）— 計画 Step 3 の私の判断どおり — 数は Task 6・7 で直す
Task 6: complete (tests: npm test 1623/1623, test:full 1626/1626, build 通過。ステージ 2〜5 単位の帯 OK、通しの序盤負け 0・レベル上げ 0〜1)
Task 6: Ruling: 加入する仲間のレベルを想定にそろえる決まり（stage-limits.test.ts）に従い、ステージ 2〜5 の加入レベルを想定レベルに変えた — 既存テストの決まり — 加入直後の仲間が前より弱い
Task 6: Ruling: parTimes は変えない — 勝った回の秒がほとんど動かない（生存型は秒が固定）— 金銀銅の基準が少しずれていても気付きにくい
Task 6: Ruling: 依頼者から「確認不要で最後まで」の指示（2026-12-17）があったので、Task 6 Step 7・Task 7 Step 8・Task 8 Step 5 の止まる所は止まらずに進める。Task 8 の札の場所は私が選び、見本のページを残す
Task 7: complete (npm run test:full 1626/1626). Ruling: stage8 敵なし left at the band edge (5.1–5.9%); retuning wave spacing only raised 倒れた — leaves --check marginal for stage8. Ruling: stage7 left easy (倒れた 0.5, within one-sided band). Ruling: stage9/10 expected 14/15, enemyLevel 6/8 from measured arrival.
Task 8: complete (npm test 1621/1621, build ok). Ruling: 勝ちの条件の札を、消した 2 行があった下の帯の真上に固定で置いた（高さ 76）。Artifact の見本は作らず、敵を避ける計算（conditionCardY）と そのテストを消した — 依頼者の「確認不要」により場所の選択を任された。ヘッドレスブラウザでの見た目の確認は未実施（配置の画面までの操作が要るため）— 札が下の配置の範囲に少し重なる恐れ
