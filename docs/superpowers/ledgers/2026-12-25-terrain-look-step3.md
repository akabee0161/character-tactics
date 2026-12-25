# SDD ledger — plan: docs/superpowers/plans/2026-12-25-terrain-look-step3.md
Pre-flight:
- T1→T2: T2 は tile の崖の絵を別に作る。共有なし。
- T1→T3: 画像名 stand-<名>.png と炎の行・上限の寸法。plan の表と T3 の置き方が一致。
- T2→T3→T4: NEW_ART・hasNewArt を T2・T3 が足し、T4 が terrainImages に改名。順に触るので衝突なし。
Task 1: note: forge はリポジトリ内の pixel-asset-forge/（隣の同名リポジトリではない）
Task 1: complete (commits 1f02702..0f32a7c, tests: npm test →    Duration  68.07s (transform 4.00s, setup 0ms, collect 26.87s, tests 17.01s, environment 22ms, prepare 7.32s))
Task 2: Ruling: patchLayers と variant を field.ts へ移した — cliff-art と ground-art の両方が使い、互いの import が輪になるのを避けるため — 違えば戻す
Task 2: Ruling: 上の段の下端と下の段の上端の割れ目の x は固定し、面の段差は岩の割れと横の段で出した — どの通りの組み合わせでもつながるように — 違えば cliff_high・base・low の描き直し
Task 2: complete (commits 0f32a7c..2cefdf3, tests: npx vitest run src/render/terrain src/engine →    Duration  23.87s (transform 2.79s, setup 0ms, collect 7.03s, tests 5.27s, environment 8ms, prepare 3.47s))
Task 3: complete (commits 2cefdf3..b86ed7f, tests: npx vitest run src/render src/engine →    Duration  43.07s (transform 4.55s, setup 0ms, collect 13.09s, tests 8.48s, environment 19ms, prepare 6.39s))
Task 3: Ruling: 縦の柵は 16px ごとの短い杭（約 13px）と、間の横木の帯にした — 高い杭は横木が隠れてトーテムに見えた — 違えば fence_v の描き直し
Task 3: Ruling: 村の地面を草にしたので、field.test と ground-art.test の今の絵の村を前提にした 2 件を書き換えた — 設計書が村を立つ物にしている — 違えば戻す
Task 4: complete (commits b86ed7f..9503d26, tests: npm test →    Duration  107.59s (transform 5.47s, setup 0ms, collect 40.39s, tests 26.55s, environment 33ms, prepare 12.15s))
Task 5: note: 全 20 ステージを撮って確認。前の工程との違いは村のまわりだけ。bench の中央値（ms/frame、5 回、load 5〜6）は develop→branch で stage7 0.81→1.09、stage16 5.61→5.95、stage5 0.63→0.93（増えは 0.34 以下。基準 0.5 以下）。git diff develop -- assets/stages は空
Task 5: complete (commits 9503d26..d8ba9c4, tests: npm run test:full →    Duration  166.75s (transform 7.66s, setup 0ms, collect 58.01s, tests 52.45s, environment 60ms, prepare 17.94s))
Final review: Fable は月の利用上限（429）で使えず、Opus で実施（Critical 0・Important 1・Minor 5、With fixes）
Final: fixed 縦の柵が 32px ごとに 2px 切れる — terrain-images.test「32px ずつ 南へ 重ねても、切れ目が 出ない」RED→GREEN
Final: fixed 崖のふちの欠けが深く、影が離れて見える — 欠けを 3〜4px から 1〜2px にした。terrain-images.test「透明な ふちは 2px まで」RED→GREEN
Final: fixed 訪れた村の差が小さい — 屋根・壁・土台をもう 1 段暗くした。terrain-images.test「まだの 村より 3 割近く 暗い」RED→GREEN
Final: fixed SPEC の fence_v の説明（東側→真ん中）と、「新しい地面」などの古いコメント（文言だけでテストなし）。suite 2013/2013
Final: Ruling: 外柵の縦の列が段々に重なって見えるのはそのまま — 計画が同じ正面の絵を重ねると決めている — 違えば縦の外柵の絵を描き足す
Final: Ruling: 家のすぐ後ろの人はほぼ隠れたままにする — 設計書が HP バーで見せると決めている — 違えば家を低くする
Final: Ruling: ステージ 3 の村のまわりの砂利に草が四角く残るのはそのまま — 前の絵も草の背景で、地図は変えない約束 — 違えば legend を village-gravel にする
Final: Ruling: たき火は影なし、ランプの灯が輪の中心より約 3px 東、読み込み中に外柵の影が 4px はみ出す件はそのまま — 計画の指定どおりか、遊ぶ人に分からない — 違えば数値を足すだけ
Final: Ruling: 暗いステージで崖の上の面の明かりは弱めない — 崖があるのは明るい 5 だけ — 暗い崖のステージを作るときに足す
Final: Ruling: 4 マスでない家・2×2 でないテントの地図は扱わない — 全ステージが組に収まることをテストが見ている — 新しい地図で組を崩すとテストが落ちる
PR review: Ruling: 縦の柵の専用の絵（fence_v）をやめ、縦に続く列も横の柵（fence_h）を 1 マスずつ重ねる — 杭を縦 1〜2 列に並べる絵は、案を変えて描き直しても鎖や棒に見えた。外柵と同じ描き方で、通れないマスの幅とも合う — 違えば縦の絵を描き足す
