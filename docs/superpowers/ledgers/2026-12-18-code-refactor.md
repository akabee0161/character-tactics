# SDD ledger — plan: /home/ubuntu/workspace/character-tactics/docs/superpowers/plans/2026-12-18-code-refactor.md
Pre-flight: Task1→2 (window.__shot), Task3→4 (balance-measure imports flow → save; layers test), no other shared interfaces beyond named
Task 1: complete (3be4462d, tests: npm test → 1632 passed, build ok)
Task 2: Ruling: readPng が色の型 2（RGB）に対応していなかった（Chromium のスクリーンショットは RGB）— png-node.ts を型 2 対応にし、旧テスト「型 2 はエラー」を型 0 に変えた — 戻す費用は小さい
Task 2: complete (0a6ff03c, tests: vitest src/dev+png-node ok; shots a/b compare 15 match)
Baseline: 比べる元 = 0a6ff03c (out/refactor-baseline/{shots,balance.json}; balance 2回 cmp 一致)
Task 3: complete (06ee2c2c, tests: npm test 1637 passed, build ok)
Task 4: complete (8609021f, tests: npm test 1638 / test:full 1641 passed, build ok, shots 15 match, balance cmp same). Ruling: 計画の層表は render→ui を禁じていないが Step 4 と PR2 の都合で render→ui も禁じた（Rect→core/types, FACE_PX→render/sprites, objective-text→render, clear-time→core）— 戻す費用は小さい
Task 5 steps 1-2 done (unit-view exit 0; HANDOVER updated)
Final: fixed shots-compare exit codes (bad PNG, empty dirs) — manual RED(1/0)→GREEN(2/2), npm test green. Final: minors fixed: stale comments, png-node header, README exit code/same-machine note, layers test file-count guard. Final: Ruling: 設計書の目標3は core へ・計画は save/progression.ts — 計画に従った（計画が優先）
Task 5: complete (PR #103 作成、マージ待ち)
PR2 start: branch feat/refactor-screens from develop 5f57febe
Task 6: Ruling: Scene の enter と goTo の enter 呼び出しは作らず、入るときの準備が要る画面は入り口の関数（enterSelect 等）を出す — goTo から全画面の表を引くと app.ts ↔ scenes.ts ↔ 各画面の循環 import になるため — 戻す費用は小さい（goTo を表引きに替えるだけ）
Task 6: complete (commits 5f57feb..9c9bee0, tests: npx tsc --noEmit → (no output))
Task 6 extra evidence: npm test 1639 passed, build ok, shots 15 match, balance cmp same
Task 7: Ruling: ステージ選択で 2 本目の指が一覧の送りを奪っていた（旧 main.ts は stageDrag を上書き）— Review Focus 1 に合わせ、送っている間は 2 本目の指を無視する修正をした。画面 15 枚には出ない — 戻す費用は小さい
Task 7: Ruling: 実装を先に移してからテストを書いた（移動のため）。テストが本物の故障を捕まえることは、2 か所をわざと壊して落ちるのを見て確かめた（2 本目の指・書けないときの hasSave）
Task 7: complete (commits 9c9bee0..a8efb7f, tests: npm test → 1654 passed; build ok; shots 15 match; balance cmp same)
Task 8: Ruling: 計画は ui/talk.ts を screens/talk/talk-state.ts へ移すとしたが、wrapText を layout・card-view が、TalkState を BattleSession が使うので、Global Constraints（2 つ以上の画面が使う物は shared）に従い screens/shared/talk-state.ts へ移した — 戻す費用は小さい
Task 8: complete (commits a8efb7f..64d5f1f, tests: npm test → 1662 passed; build ok; shots 15 match; balance cmp same; mutation 2 件で落ちるのを確認)
Task 9: Ruling: Task 10（main.ts を起動とループだけに）の中身は、switch を無くすと同時に済んだので Task 9 のコミットに入れた（main.ts 142 行）。Task 10 は確かめだけ — 費用なし
Task 9: Ruling: 題名・ステージ選択・結果・負けの画面では演出（effects）の時間を進めない（旧 main は戦闘があれば全画面で tickEffects していた）。次のステージで演出は作り直されるので見えない — 費用は小さい
Task 9: complete (commits 64d5f1f..c44367c, tests: npm test → 1674 passed; build ok; shots 15 match; balance cmp same; mutation 2 件で落ちるのを確認)
Task 10: complete (Task 9 のコミットに含む。main.ts 142 行・tsc --noUnusedLocals で src/main.ts に未使用なし; tests 1674 passed, shots 15 match)
Task 11: Ruling: stat-card.ts の defOf は統合しない。draw.ts の defOf（無ければ灰色の代わり）と違い、無ければ例外を投げる約束で、札を作る側の不具合を隠さないため — 費用は小さい
Task 11: Ruling: 戦闘だけが使う drawSpeechBar・drawFallenBanner は計画の hud.ts ではなく battle/view.ts に置いた（Global Constraints: 1 画面だけが使う物はその画面のフォルダ）— 費用なし
Task 11: complete (commits c44367c..d9878a8, tests: npm test → 1674 passed; build ok; shots 15 match; balance cmp same)
Task 12: Ruling: interrupts は screens/battle、scroll と select-tap は screens/select、result-text は screens/result。fallen・speech・levelup・debug・overlay・stat-card・card-view・hit・input は session と app の型や複数の画面が使うので screens/shared — 計画の置き場所の指定がないファイルを、使う画面が 1 つなら画面へ、複数なら shared へ — 誤りなら移すだけ
Task 12: Ruling: BTN の名前を画面ごとの定数に替えた（titleNew→NEW_BTN など 6 つ）— layout を画面ごとに分けたため、BTN のまとまりが残らない — 誤りなら名前の付け直しだけ
Task 12: README の「構成」と DOM を参照しない層の一覧を screens に合わせて直した。layout のテストは 37 件 → 41 件（分けたときに画面の中に収まるかを画面ごとに足した）
Task 12: complete (commits d9878a8..8d68bbe, tests: npm test →    Duration  54.51s (transform 3.18s, setup 0ms, collect 17.86s, tests 14.63s, environment 21ms, prepare 6.71s))
Final review: code-reviewer (opus) — Critical 0・Important 0・Minor 5。依頼者の決まり（Minor も PR 前に直す）に従い、1・2・4・5 を直した
Final: fixed endBattle と配置の persist に専用のテストが無い — 「勝ち・負けで戦闘を終えると…持ち越さない」「「始める」のセーブは hasSave も立てる…」 RED（endBattle を外す・persist を外す）→GREEN、suite 1687/1687
Final: fixed 重ねる物で操作が終わるテストが openOverlay を直に呼ぶ — 「2 本目の指で「出撃を 選ぶ」を押すと…」 RED（openOverlay の後始末を外す）→GREEN
Final: fixed 層のテストの穴（globalThis・navigator・performance など、test-app の import）— DOM_NAMES を足し、test-app を本番コードが import しない確認を追加。RED（わざと入れる）→GREEN
Final: fixed draw.ts の空行の重複
Final: Ruling: 配置で 1 本目の指が動かしている間も、2 本目の指で「出撃を 選ぶ」「始める」は押せる（元のコードどおり）— ボタンは新しいジェスチャではなく、どちらも 1 本目の操作を終える（「始める」は dragMap を残すが、戦闘は pointerStart が無ければ使わず描かない）— 誤りなら守りの行をボタンより上へ移す 1 行の変更で、見た目の振る舞いが変わる
Task 13: complete (unit-view OK, 進捗の欄 f466d0e, review fixes 488bc4e, PR #104 to develop; not merged)
Final: 依頼者が確認（12-18）: 配置で 2 本目の指が「出撃を 選ぶ」「始める」を押せるのは今のままでよい
Task 14: complete (commits ac16fcf..97a16108, tests: npm test → 1684 passed; build ok; unit-view ok; shots 15 match; balance cmp same)
Task 15: complete (commits 97a16108..10107e1f, tests: npm test → 1684 passed; build ok; shots 15 match; balance cmp same; README 構成表・コードが要るもの更新)
Final: Ruling: 最終レビューは fable が月の利用上限（429）で動かず、opus の code-reviewer で行った — 最も能力の高いモデルが使えなかったため — レビューの深さが 1 段下がる
Final: fixed Minor 3 件（registry.ts のコメントの schema.ts・README の palette.ts/base.ts/sprites.ts の抜け）— 文言のみでテストで落ちる物が無いため RED なし、tsc ok。進捗の欄を工程 3 ← 今ここ・15/18 に。test:full 1687/1687
Task 16: sample artifact created (https://claude.ai/artifact/RHgx1FDwtKXMJh8X2FbpJg), waiting for user approval before Task 17 (plan Step 2)
Task 16: complete (見本 承認済み 12-18: 印は下端の∨・上端の∧・右端のバーのみ、文なし、見出し横の三角なし)
Task 17: Ruling: 見本の「∨」の上下の揺れは Canvas では付けない（描画に時計を渡さず、撮影を決まった絵にするため）— 印の位置・形は見本どおり — 戻す費用は小さい
Task 17: Ruling: scroll.ts（maxScroll・clampScroll・isTap）を select から shared へ移した（ステージ選択と出撃の一覧の 2 画面が使うため。Global Constraints）— 誤りなら移すだけ
Task 17: Ruling: 出撃の一覧の送りと指の追跡は SortieOverlay の scrollY・drag に持ち、入力は overlay-layer の overlayPointer* に集めた（配置の scene が呼ぶ）— 計画どおり Overlay の中に持つ形 — 費用なし
Task 17: Ruling: 送っている間の 2 本目の指は一覧の枠を押せないが、「決める」は押せる（配置の「出撃を 選ぶ」「始める」と同じ扱い）— 誤りなら守りを上へ移す 1 行
Task 17: complete (npm test 1718 passed; shots 既存 15 枚差 0・新 5 枚は基準なし; balance cmp same; RED→GREEN を各テスト群で確認)
Final review: code-reviewer (opus) — Critical 0・Important 2・Minor 7。fable は月の利用上限（429）で動かず opus で行った（前回と同じ）
Final: fixed I-1 仲間の一覧で見えていない枠の札が開く（ステージの一覧も同じ形）— 「仲間の一覧: 範囲の中で押して、下の外…」ほか 4 件 RED→GREEN、suite 1728/1728
Final: fixed I-2 ∨∧の揺れを落とした Ruling の理由が誤り（描画は nowMs() を読め、?shot では決まった値になる）— 見本どおり揺れを付けた（Canvas 描画のためテストなし、shots 目視）。Task 17 の Ruling 1 は撤回
Final: fixed M-1 縦だけで見ていたタップ判定を縦横の距離に — 「isTap（横の動きも見る）」「横に大きく動かしたときは入れ外しにならない」RED→GREEN
Final: fixed M-3 古いコメント 2 件（文言のみ）、M-4 README の表に map-pointer・input・hit と levelup に layout が無い注記、M-5 README の見出しの階層（分け方を ###、項目を ####、ステージの細目を #####、見出しの前後に空行）（文言のみ）
Final: fixed M-6 写した仲間の id と台本の対応を確かめるテスト（「台本 full18 の members にある shot-ally*…」。今は通るので RED なし。本物の仲間が増えると落ちる）
Final: Ruling: M-2（押した瞬間でなく離したときに起きる）は直さず PR の「変更点」「リスク」に書く — 縦送りとタップの区別に必要な挙動 — 費用なし
Final: Ruling: M-7 HANDOVER の進捗は依頼者の指示（工程 4 ← 今ここ、段階: 完了）のまま — 作業の指示どおり
Final: Ruling: 送り中に 2 本目の指で「決める」を押せる件は PR の「リスク」に書く（レビューも妥当と判断）
Task 18: complete (npm test 1725 passed, test:full 1728 passed, build ok, unit-view 0 NG, shots 既存 15 枚差 0・新 5 枚は基準なし, balance cmp same)
CodeRabbit 指摘（PR #106）: 依頼者の判断（12-18）で直した — 1 allies の上限 MAX_SHOT_ALLIES=100（有限の整数のみ）、2 一度 TAP_SLOP を超えて動かした操作は開始点へ戻して離してもタップにしない（moved）、3 仲間の人数の固定をやめた（registry.test・loader.test・shot-mode.test。方針 A）、4 ?shot&allies のときの保存を元の保存先へ書かない（shotStorage）。1・2・4 は落ちるテストを先に書いて RED→GREEN、suite 1733/1733、shots 既存 15 枚差 0、balance cmp same
