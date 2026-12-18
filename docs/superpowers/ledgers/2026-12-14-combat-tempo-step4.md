# SDD ledger — plan: /home/ubuntu/workspace/ct-combat-tuning/docs/superpowers/plans/2026-12-14-combat-tempo-step4.md
Pre-flight: Task 2 の加入レベル(JSON) ↔ Task 3 の測定、Task 1 の帯 ↔ Task 3 の判定、Task 6 の見本 ↔ Task 7 の描画。競合なし。
Task 1: complete (commits 824d176..e29cac2, tests: npx vitest run src/core/balance-measure.test.ts →    Duration  6.87s (transform 744ms, setup 0ms, collect 1.21s, tests 5.33s, environment 0ms, prepare 88ms))
Task 2: complete (commits e29cac2..ab11d79, tests: npx vitest run src/engine/stage-limits.test.ts →    Duration  1.50s (transform 660ms, setup 0ms, collect 1.11s, tests 38ms, environment 0ms, prepare 96ms))
Task 3: 測定と結果文書をコミット（a2296866）。依頼者の返事待ちで停止（①帯から外れたステージの調整 ②遊び直しの数え方）。Task 4 以降は返事後。
Task 3: Ruling(依頼者 2026-12-14): 帯から外れたステージ（想定−2 の上端超え、stage2・3 のピンチ下限割れ）は許容し調整しない — 依頼者の明示 — 波・敵は変えない。②遊び直しの数え方は未回答
Task 4: skipped — Ruling(依頼者 2026-12-14): 遊び直しの数え方は B（今のまま、想定に届くまで）。測定で外れておらず、A は整合性のための私の提案だった — 依頼者が取り下げ — Task 4 の README/コードは変えない
Task 5: 測定 xpRate=1（上限）で stage10 着時ニナ Lv9.5、他14人の中央値は約16.0、比0.59 < 目標0.7。上限内では届かない。依頼者に質問のため停止（ally16.json は 0.5 に戻した）
Task 5: skipped — Ruling(依頼者 2026-12-14): ニナの xpRate は 0.5 のまま。上限 1 でも比 0.59 で目標 0.7 に届かず、依頼者が遊んで必要と思ったら調整すると決めた — 依頼者の明示 — 変更なし
Task 6: 見本を Artifact に公開（https://claude.ai/artifact/1353H78j72uKu81khqhZtS）。依頼者の承認待ちで停止
Task 6: complete — Ruling(依頼者 2026-12-14): 見本どおり承認（結果『倒れた 仲間 N人 金/銀/銅』+『最少 N人（記録更新！）』、一覧『金 倒れた N人』、記録なしは何も出さない）
Task 7: Ruling: 既存の flow.test の clear の toEqual 3 件を toMatchObject に — ClearRecord に項目が増えたため時間の項目だけを見る形に直した — 時間の記録の検査は同じ
Task 7: complete (commits a229686..0b75b75, tests: npx vitest run src/ui/clear-time.test.ts src/ui/flow.test.ts src/save/save.test.ts →    Duration  3.09s (transform 1.04s, setup 0ms, collect 1.93s, tests 59ms, environment 1ms, prepare 337ms))
Task 8: Ruling: 最終の通しは流さない — Task 3 の測定後にシミュレーションの挙動を変えていない（Task 7 は保存と描画のみ、Task 4・5 は見送り）— 無し
Final: 最終レビューは fable で月の上限により失敗 → opus で実施（指示どおり）
Final: Critical・Important なし。Minor 1〜3（README 312 行の survive 説明・117 行の通しの帯の説明・結果文書への参照）は README を直した
Final: minor (deferred): flow.test の加入者テストは作り物の BattleState の joined だけを見る（completeRecruit からの通しのテストが無い。実装は確認済み）
Final: minor (deferred): stage-limits.test の count 11 の固定は加入の増減でも落ちる
