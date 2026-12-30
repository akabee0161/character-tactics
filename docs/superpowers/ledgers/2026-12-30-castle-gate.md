Task 1: Ruling: 承認された C の壁は正面が 64px で、wall-art.test の「16・32・48px だけ」に反する。テストを「64px は stage9・17 だけ」に直し、docs/development.md の 1 行を合わせた — 描画は 4 段に対応済みで見本 C が承認済みのため。違っていれば壁を低くする地図に直し直す
Task 1: complete (commits 9c37e0e..44082e3, tests: npm test →    Duration  83.24s (transform 4.24s, setup 0ms, collect 32.07s, tests 23.67s, environment 25ms, prepare 8.47s))
Task 2: complete (commits 44082e3..44082e3, tests: npx vitest run src/engine/stage-gate.test.ts src/render/terrain →    Duration  6.27s (transform 1.13s, setup 0ms, collect 2.17s, tests 1.69s, environment 2ms, prepare 703ms))
Final review (opus): Critical/Important なし、Minor 3 件
Final: fixed 壁の高さのコメントが古い（wall-art.ts）・forge の SPEC に 64px が無い・ステージ 9 の測定の予定が HANDOVER に無い — コメントと文書だけなのでテストは足さない、npm test 2153/2153・build 成功
Final: Ruling: 増援の場所が生きている見張りと重なり、空きマス（最大 y=208）に押し出される — 足元は必ず歩けるマスなので直さず、main へ出す前の測定で parTimes も見る。違っていればステージ 9 が少し難しくなる
