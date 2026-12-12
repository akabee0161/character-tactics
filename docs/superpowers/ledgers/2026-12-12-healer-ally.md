# SDD ledger — plan: /home/ubuntu/workspace/character-tactics/docs/superpowers/plans/2026-12-12-healer-ally.md
Pre-flight: Task1 skillAmount→Task4 teate (consumes); Task2 xpRate/Task3 heal/Task4 teate→Task5 ally16; Task3 heal→Task6 bot; Task7 levelsOnArrival→Task8. No conflicts found.
Task 1: complete (commit 0237b5d8; baseline measured, 帯0/10, doc started)
Ruling(T1): 基準で帯に入るステージが 0 になった — 計画どおり hpScale を動かさず記録して進む — 帯に戻すには別途 hpScale の再調整が要る（最後に報告）
Task 2: complete (xpRate; npm test 1450/1450 pass)
Task 3: complete (heal; npm test 1455 pass)
Task 4: complete (teate; npm test pass 1460)
Task 5: complete minus Step7 screenshots (commit done; npm test 1463 pass; forge unittest 826 OK)
Ruling(T5): M9 の並びのテストは ally13 を ally16 に同じ位置で置き換えた — M9 は『加わった順の例』で期待値の並びを変えずに済む — 実際の加入順と違うが試験の意図（8人超の候補）は同じ
Ruling(T5): sprites.json に ally16 は足さない — 仮の絵は生成器で作り forge の書き出し対象ではない — 影響なし
Ruling(T5): balance-party.test・balance.test のステージ2の加入が 2 人になった期待値を直した（計画に無い既存テスト）
Task 6: complete (bot; npm test 1465 pass, 33.8s, balance.test 5.0s)
Task 7: complete (levelsOnArrival, RESULTS_VERSION 2; npm test 1468 pass)
Task 8: complete (values unchanged; xpRate 0.5; doc written; npm test 34.4s, full 36.7s)
Ruling(T8): 帯に入るステージ 0 — hpScale は動かさない（計画） — 依頼者に報告
Task 9: complete (build ok, npm test 1468)
Final: fixed minors (敵の xpRate/heal 拒否 RED→GREEN, suite 1470/1470; README・カード文・テスト・HANDOVER・結果文書)
