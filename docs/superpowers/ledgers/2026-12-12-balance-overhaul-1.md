# SDD ledger — plan: /home/ubuntu/workspace/character-tactics/docs/superpowers/plans/2026-12-12-balance-overhaul-1.md
Pre-flight: T4 runBattle(sortie)/randomSortie -> T5/T6/T7; T5 expectedSave -> T6; T6 balance-measure.ts -> T7/T8. No conflicts found.
Task 1: complete (perf 29s->22s on balance -- 2, table diff identical; profile flat, hasLineOfSight/lineCellsAll ~10% each so step 6 skipped; npm test pass)
Task 1: Ruling: fields.test.ts の「セルを戻っても再計算する」は not.toBe(first) で同一性を見ていたが、共有キャッシュで同じ物が返るため、dist の toEqual に直した（byUnit.size 1 の確認は残す） — 意図は保持枚数の上限 — 戻しても害は小さい
Task 2: complete (commits c124e8a..cc209a2, tests: npm test →    Duration  28.65s (transform 2.25s, setup 0ms, collect 9.04s, tests 5.21s, environment 13ms, prepare 4.38s))
Task 3: complete (commits cc209a2..b0a3144, tests: npm test →    Duration  30.41s (transform 2.19s, setup 0ms, collect 9.70s, tests 5.42s, environment 14ms, prepare 4.71s))
Task 4: complete (commits b0a3144..b1b1860, tests: npm test →    Duration  33.03s (transform 2.36s, setup 0ms, collect 10.69s, tests 5.52s, environment 15ms, prepare 5.02s))
Task 5: complete (commits b1b1860..723e00b, tests: npm test →    Duration  34.14s (transform 2.40s, setup 0ms, collect 11.93s, tests 5.82s, environment 15ms, prepare 5.03s))
Task 6: Ruling: StageStat に expectedLevel を足した（表の「想定Lv」列に要る。計画の型に無かった） — summarizeStage が stage から入れる — 無くても動くが列が出せない
Task 6: Ruling: 旧 TARGET_BANDS・isOutOfBand・formatTable のテストは移さず消した（旧帯は廃止し新しい 4 つの帯のテストに置き換えたため）。tools/balance.ts は Task 8 まで仮に trialStage 全ステージ・N シードを流す形に直した — playThrough/measure を消す Task 6 で CLI を壊さないため — Task 8 で作り直す
Task 6: complete (commits 723e00b..39fbe39, tests: npm test →    Duration  32.97s (transform 2.26s, setup 0ms, collect 10.06s, tests 6.22s, environment 14ms, prepare 5.27s))
Task 7: note: npm run test:full = 38s (docs said ~25min before; before-time to be measured at the end in a worktree of e85ff5d1)
Task 7: Ruling: countReplays の k 回目のシードは seed*1000+k（計画に無かった具体値）; playThrough は countReplays に seed をそのまま渡す — 衝突しても影響なし
Task 7: complete (commits 39fbe39..3a630cd, tests: npm test →    Duration  35.66s (transform 2.32s, setup 0ms, collect 11.54s, tests 7.09s, environment 15ms, prepare 5.23s))
Task 8: complete (commits 3a630cd..f665916, tests: npm test →    Duration  32.33s (transform 2.32s, setup 0ms, collect 10.03s, tests 6.86s, environment 14ms, prepare 4.70s))
Task 9: Ruling: @action-validator/cli は npx での外部取得が拒否されたため使わず、python yaml の構文確認と plan ジョブのシェル部分の手元実行で確かめた（Actions での実行は push 後）
Task 9: pinned upload-artifact v4.6.2 ea165f8d65b6e75b540449e92b4886f43607fa02, download-artifact v4.3.0 d3f86a106a0bac45b974a628896c90dbdf5c8093 (git ls-remote で確認。download-artifact の v4 系の最新は v4.3.0)
Task 9: complete (commits f665916..00eed88, tests: git diff --stat HEAD~1 →  1 file changed, 154 insertions(+))
Task 10: complete (commits 00eed88..c956db6, tests: npm test →    Duration  32.53s (transform 2.30s, setup 0ms, collect 9.99s, tests 6.69s, environment 16ms, prepare 4.87s))
Final: review (opus): no Critical/Important. Verdict ship.
Final: minor (deferred): balance.yml の report が npm run の見出し 2 行を job summary に入れる（npm run -s にする）
Final: Ruling: レビューの Minor「trialStage が expectedSave と randomSortie に同じ seed を渡し偏る」は直さない — 3000 シードで選ばれた仲間と選ばれなかった仲間のレベル差は 0.01〜0.02（ノイズ）で、レビューの +0.17 は開始時加入者（セーブ上のレベルが別）を含めた計測の見かけだった — 直すと測った数字が変わるだけ
Final: minor (deferred): balance.yml の stages 入力は空白・重複を整えない（"stage3, stage7" や重複でジョブが落ちる）
Final: minor (deferred): mergeResults は同じ stageId+seed の重複に気付かない（古い JSON が残っていると二重に数える。Actions 内では起きない）
Final: minor (deferred): fields.ts の冒頭コメントの「保持する枚数は固定」が、computeFlowField の共有キャッシュと食い違う（動きは問題なし）
