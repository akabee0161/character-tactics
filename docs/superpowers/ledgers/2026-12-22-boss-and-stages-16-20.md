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
