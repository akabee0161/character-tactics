# SDD ledger — plan: docs/superpowers/plans/2026-12-22-boss-and-stages-16-20.md
Scope: 第 1 部 (Task 1-6) のみ
Pre-flight: T1→T2/T3 AiDef static・VictoryCond boss（名前一致）; T2→T3 inSpell/BattleState.spell/PendingSpell（一致）; T2→T4 SimEvent spellLanded{pos,radius}（一致）; T2/T3→T5 escapePoint(grid,from,spell,flying)・EnemyDef.spell（一致）; T5→T6 stage20→trialSave（一致）。衝突なし
Task 1: complete (commits 00d79f5..a2d472d, tests: npm test →    Duration  58.32s (transform 3.97s, setup 0ms, collect 20.77s, tests 15.21s, environment 21ms, prepare 6.79s))
Task 2: complete (commits a2d472d..6e439a3, tests: npm test →    Duration  54.07s (transform 3.01s, setup 0ms, collect 18.23s, tests 14.93s, environment 19ms, prepare 6.49s))
Task 3: complete (commits 6e439a3..d6b4ef1, tests: npm test →    Duration  54.90s (transform 3.04s, setup 0ms, collect 18.88s, tests 15.20s, environment 19ms, prepare 6.30s))
Task 4: complete (commits d6b4ef1..35cfed3, tests: npm test →    Duration  55.22s (transform 3.08s, setup 0ms, collect 18.68s, tests 15.38s, environment 19ms, prepare 6.38s))
Task 5: Ruling: boss01 の maxHp 900 が BAR_MAX.maxHp 190 を超える — BAR_MAX は変えず（変えると仲間の棒が全部縮む）、ガルムと同じくテストの HP の検査から外す。棒は barRatio が満タンに収める — 違うなら HP の棒の見え方だけ
Task 5: Ruling: ステージ 20 の数字を出発点から変えた（HP 900→3600、弾 15→10、大魔法 34→28、波 6 秒間隔 24 体→24 秒間隔 9 体、parTimes 90/102/123） — 出発点はクリア中央値 39.7 秒、HP だけ上げると勝率が 0〜27%。40 シードで 勝率 77.5・倒れた 1.6・94.4 秒・時間切れ 0 — 違うなら数字の調整だけ
Task 5: Ruling: 上の帯の「増援が 来る！」が「ボスの 体力」の札に重なるので、重なるときは左へ寄せる（top-bar.ts） — 撮った絵で確認 — 違うなら見た目だけ
Task 5: complete (commits 35cfed3..d97eda8, tests: npm test →    Duration  57.52s (transform 3.24s, setup 0ms, collect 19.06s, tests 15.78s, environment 23ms, prepare 7.04s))
Task 6: complete (commits d97eda8..25e66f8, tests: npm test →    Duration  56.23s (transform 3.08s, setup 0ms, collect 18.76s, tests 16.65s, environment 19ms, prepare 6.38s))
Final: fixed 波の敵にボスの defId を書けてしまう（倒しても勝ちにならない） — schema.test 'boss の相手が…' RED→GREEN, suite 1805/1805, build ok
Final: fixed (文書) ReachCond の古いコメント・README の bot の説明
Final: Ruling: 暗いステージで赤い丸がユニットより上に描かれる — 計画の指定どおり。丸が見えることを優先 — 外れても描画順の直しのみ
Final: Ruling: 大魔法はボスの射程外の仲間も狙う — 設計書の決定どおり — 難しすぎれば spell の値で直せる
Final: Ruling: 大魔法は飛ぶユニットにも当たる — 計画の指定どおり — 当たらない形にするなら条件 1 つ
Final: Ruling: 調整後の数値（HP 3600 など） — 依頼者が私に任せた — 試遊で直す
Final: Ruling: 体力の % 表示 — 計画の指定どおり — 表示の文言のみ
Final: Ruling: ?trial は本番ビルドでも効く — 本物のセーブは変えないので害がない — 塞ぐなら main.ts の条件 1 つ
Final: Ruling: 敗北画面に予告の丸が残ることがある — 見た目だけ — 直すなら描画の条件 1 つ
Final: Ruling: boss-stage.test が balance/bot を読む — 計画の指定どおり
Final: Ruling: ボスに王冠の印が無い — 計画に無い。絵とサイズで見分けられる — 足すなら描画の追加
Final: Ruling: README のステージ 1 の文の重複 — この差分より前からある

## 第 2 部 (Task 7-10、2026-12-23)
Pre-flight: T7→T9 stage16〜19.json・STAGE_TARGETS（一致）; T7→T8 ?trial と配置の画面（一致）; T9→T10 結果 doc・expectedLevel（一致）。衝突なし
Task 7: complete (commits 76768369..3fe1fea4, tests: npm test 1818/1818, build ok)
Task 7: Ruling: ステージ 11 以降の敵の数・見た目・弓とまじない師・レベルの順を見るテストを足した（計画に無い） — Task 9 の調整で決まりを壊さないため — 違うならテスト 1 件を消すだけ
Task 7: Ruling: 最初の敵の座標は計画に無い分を自分で選んだ（19 は折り返しごとに 3 体） — 配置の画面を依頼者が見て OK — 違うなら座標の直しだけ
Task 8: complete（配置の画面を Artifact で見せ、依頼者が OK）
Task 9: complete (commits 3fe1fea4..ad043e16, tests: npm run test:full 1821/1821, build ok)
Task 9: Ruling: 16〜19 の波と最初の敵を帯に入るまで変えた（値は結果の文書） — 依頼者が任せた — 試遊で直す
Task 9: Ruling: ステージ 20 の expectedLevel を 23→24、parTimes を 91/104/125 — 通しの平均 24.7 の切り捨て。23 との差は 2 未満 — 違うなら 2 つの値だけ
Task 9: Ruling: 想定レベルのボルグとガンツは 17・19 で 1 ダメージしか受けないが enemyLevel を変えない — 32 まで上げても変わらず、ほかの仲間が倒れるだけ — 試遊で易しすぎれば盾役の守備か敵の攻撃力を見直す
Task 9: Ruling: レベルの上限は 60 のまま — 20 に着いた時点の最高 44 — 違うなら growth.json の 1 値
Task 10: Ruling: 撮影の台本の boss20 を 19 本クリア済み・Lv24 にし、一覧の末尾の 1 枚を足した — 20 本になり 20 が開かなくなるため — 台本だけ
Final review: 上位モデル（fable）は月の利用額の上限で起動できず、このセッションと同じモデルの新しいエージェントで 1 回受けた
Final: fixed (Important) ピコを移動させるだけでステージ 19 に約 8 秒で勝てる — stage19-rush.test.ts RED→GREEN, suite 1823/1823
Final: fixed (Minor) ステージ 19 の盾持ち (112,448) が配置の線から 80px — (112,368) へ移し、測り直した
Final: Ruling: 抜け道は半円の壁でなく stage19 の barred（ピコ）で塞いだ — 半円は急降下で越えられ、クリアの秒も帯の外になる — 依頼者がピコを使わせたいなら barred を外して別の手を考える
Final: Ruling: ピコを外した後、19 は enemyLevel 21・波 4.5 秒 28 回・parTimes 91/104/125 に合わせ直した — 顔ぶれが変わりクリアが 85 秒になったため — 数値だけ
Final: Ruling: ステージ 1〜18 の飛行の直行・急降下での直行は今回直さない — 今回の差分ではない（11・14 は移動だけでは勝てないことをレビューで確認、急降下は未確認） — 穴があれば別の作業
Final: Ruling: 17 の盾の壁は左右の端から回り込める — 地形は計画の指定どおりで、全部倒す勝ち方なので結局戦う — 地形の直しのみ
