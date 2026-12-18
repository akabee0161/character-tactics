# SDD ledger — plan: /home/ubuntu/workspace/ct-combat-shape/docs/superpowers/plans/2026-12-13-combat-tempo-step1.md
Spec: docs/superpowers/specs/2026-12-13-combat-tempo-design.md（読了）
Pre-flight: T1→T2 (runSpawns), T1→T3 (wavesSpawned/waves), T3→T6 (VictoryCond), T6→T7 (純関数): 計画の Interfaces が一貫。衝突なし。
Task 1: complete (commits 596489d..a7fa0f3, tests: npm test →    Duration  37.91s (transform 3.78s, setup 0ms, collect 12.27s, tests 9.25s, environment 15ms, prepare 5.19s))
Task 2: Ruling: spawnPos は pos のマスから歩いてたどれるマス全体（4 近傍の幅優先）を調べ、空いた中心のうち Euclid 距離で最も近いものを選ぶ — 計画の「広げる幅優先」だと環の順で選び Euclid 最短にならないため。隣が全部壁・マップ外なら pos のまま — 敵が孤立マスに出て詰まるのを避ける。コスト: 誤りなら出る位置が数マスずれるだけ
Task 2: complete (commits a7fa0f3..d3a027b, tests: npm test →    Duration  37.80s (transform 2.47s, setup 0ms, collect 10.59s, tests 11.69s, environment 15ms, prepare 4.77s))
Task 3: Ruling: stage-limits の survive 秒数テストは、Task 8 で survive のステージができるまで中身が空（通るだけ）。計画どおり置き、Task 8 の npm test で実際に効く — 今は survive のステージが無いため。コスト: Task 8 までは守りが働かない
Task 3: Ruling: ゴールの円を避ける関数（goalSafeDest 等）の引数型を ReachCond に狭め、テスト用に testing.ts へ reachOf を足した — VictoryCond が判別共用体になり pos/radius を直接読めなくなったため。コスト: なし（型だけ）
Task 3: complete (commits d3a027b..aa2c04d, tests: npm test →    Duration  36.98s (transform 2.39s, setup 0ms, collect 10.38s, tests 11.40s, environment 15ms, prepare 4.67s))
Task 4: Ruling: hp-scale.test.ts に「BAR_MAX.maxHp は 120×hpScale を 10 の倍数に切り上げた値」のテストを 1 つ足した（計画は「変えずに通る」） — hpScale を戻したのに BAR_MAX を直し忘れても落ちる守りが、README の決まりにあるのにテストに無かったため（RED→GREEN を見せる材料にもなった）。コスト: なし
Task 4: Ruling: sim-combat.test の heal テストは回復役の power を 20 → 2 にした — hpScale 1 では ines の最大 HP が約 20 で、20 回復すると最大 HP でクランプして「受ける量」が検証できず、2 回目に別の味方が最小割合になるため。意図（一番割合が低い味方を power だけ回復）は変えない。コスト: なし
Task 4: complete (commits aa2c04d..d1b6145, tests: npm test →    Duration  33.55s (transform 2.52s, setup 0ms, collect 10.75s, tests 7.19s, environment 14ms, prepare 4.84s))
Task 5: complete (commits d1b6145..b3c3d80, tests: npm test →    Duration  35.38s (transform 2.52s, setup 0ms, collect 11.64s, tests 7.74s, environment 15ms, prepare 4.97s))
Task 6: Ruling: drawResult の引数を par から stage に変えた（呼び出しは main.ts 1 箇所） — hasTimeRank が victory を要るため。結果の画面の見出し「敵の 本拠地に 到達！」は reach 前提の文言だが、見た目は Task 7 の見本で依頼者と合わせるので、Task 6 では触らない。コスト: Task 7 まで survive・annihilate の結果画面の見出しが不正確（どのステージにも使っていないので実害なし）
Task 6: complete (commits b3c3d80..aa63c45, tests: npm test →    Duration  36.30s (transform 2.54s, setup 0ms, collect 11.91s, tests 7.27s, environment 15ms, prepare 5.32s))
Task 7: Step 1 完了（見本を Artifact で公開: https://claude.ai/artifact/5qtbEgKhbKajpYW6hGgSnb 、slug 27380c9a-ae97-41ea-b013-382d607158a0）。Step 2 依頼者の承認待ちで停止。見本の元画像・撮影スクリプトは scratchpad（drive.ts は stageIndex・出力先を引数に、実ゲームを CDP で撮る）。Task 8 は Task 7 の承認後。結果の画面の見出し変更も見本 ⑥ に含めた
Task 7: Ruling: 依頼者が見本を承認（質問 3 だけ「残り時間の色は変えない」に変更。時間が迫る＝勝ちに近いため）。中ほどの札は survive・annihilate だけ（reach はゴールの旗が見えるので出さない。見本どおり）。結果の見出しを victoryHeading として追加（見本 ⑥）。見本に実画面を並べて公開 — Artifact 27380c9a-ae97-41ea-b013-382d607158a0 v2。Task 8 のデータ（stage1〜3）は撮影のため先に書いたが、Task 7 のコミットには含めない。コスト: なし
Task 7: complete (commits aa63c45..7c943e0, tests: npm test →    Duration  38.23s (transform 2.48s, setup 0ms, collect 11.18s, tests 9.25s, environment 15ms, prepare 5.57s))
Task 8: complete (commits 7c943e0..a801281, tests: npm test →    Duration  38.68s (transform 2.50s, setup 0ms, collect 11.57s, tests 9.50s, environment 15ms, prepare 5.63s))
Final: review (opus, fable は利用上限で不可): Critical 0 / Important 1 / Minor 9
Final: fixed I-1 波の at が警告秒より早い — stage-limits「どの波も WAVE_WARN_SECONDS 以上」（現データで通るガード）
Final: fixed M-1 昇順検査の添字ずれ — schema.test RED→GREEN
Final: fixed M-2 annihilate で敵も波も 0 — schema.test RED→GREEN
Final: fixed M-3 残り時間の切り上げ — objective-text.test RED→GREEN
Final: Ruling: M-4 ピンチの数え方は実装（pinchShown）に合わせて README・コメントを直し、一撃で倒れた仲間は数えない — 実装を変えると damage.ts のセリフの出し方に及ぶため — 危ない局面を少なめに数える（倍率 1 では起こりやすい）
Final: fixed M-5〜M-9 文書（結果の負けの条件・README の 5 か所・HANDOVER の段階）
Final: suite 1521/1521, tsc clean, build ok
