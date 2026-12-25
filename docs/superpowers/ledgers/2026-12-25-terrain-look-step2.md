# SDD ledger — plan: docs/superpowers/plans/2026-12-25-terrain-look-step2.md

Pre-flight:
- T1→T3: 画像名 ground-<名>.png。plan の表と T3 の規則が一致。half はコード側で小マスの 8×16 を切り出す。
- T2→T4: 画像名 stand-<名>.png と寸法の上限。一致。
- T3→T4: backWalls（小マスの x の範囲）を T4 の旗が使う。NEW_ART・hasNewArt を両方が触る。
- T3 の時点では柱・祭壇などのマスは床だけになる（T4 で立つ物が出る）。
Task 1: Ruling: 色見本の中間色は見本の値をそのまま使わない所がある（敷石の明るい線は 9e9384 でなく ada08d、明るい石の線は b4a794） — 見本の値は面との差が ΔE 4 で check_colors が失敗にするため — 違えば線の色の差し替え
Task 1: note: 足した色見本は floor_{gap,low,mid,rise,glint}・stone_{black,deep,mid,dim,pale,light}・carpet_deep・candle_{hi,shadow}・orchid_glint。check_colors の assets/tile は 0 failed、warn は近い灰どうし（ΔE 6.4〜8.9）
Task 1: Ruling: 正面のれんがは、上の段の縦の目地を右端にそろえ、下の段の目地の列を通りで変えた — どの組み合わせでも段がつながり、端をまたぐれんがの色が変わらないようにするため — 違えば目地の列の描き直し
Task 1: complete (tests: validate.py OK, check_colors.py assets/tile 0 failed, ground_check OK, npm test 1862/1862, forge unittest 829 OK)
Task 2: Ruling: 玉座の左右の飾りは翼の形にした — 棒を並べた案は虫の脚に見えた — 違えば throne の描き直し
Task 2: Ruling: altar_low は 136×74（上限 136×84 以内） — 2 マスの段が収まる最小の高さ — 違えば段を足す
Task 2: complete (tests: validate.py OK, check_colors.py assets/stand 0 failed, forge unittest 829 OK, npm test 1862/1862)
Task 3: Ruling: backWalls の戻り値に top（正面の上の端の小マスの y）を足した — T4 の旗の下の端を決めるのに要るため — 違えば T4 で計算し直す
Task 3: Ruling: fringeLayers を field.ts へ移した — ground-art と floor-art の両方が使い、互いの import が輪になるのを避けるため — 違えば戻す
Task 3: Ruling: 既存テスト「新しい地面の無いマスの隣にふちを作らない」は、壁の小マスが空でなく壁の絵を返すので、ふちが無いことの確認に直した — 違えば戻す
Task 3: Ruling: じゅうたんの南の端のマスにはひし形を置かない — 金の線と重なるため（見本も最後のひし形は線の手前） — 違えば条件を外す
Task 3: Ruling: deco_floor_1 は横向きのひびから縦向きのひびに描き直した — 横向きは矢印のように見えた — 違えば絵を戻す
Task 3: complete (tests: npm test 1878/1878, tsc OK; 10 ステージを撮って目視)
Task 4: Ruling: 「上へ 16px まで」のテストは、祭壇・門・見張り台（根元が縦 2 マス）は上のマスを基準に見る（計画どおり）
Task 4: note: 燭台の明かりの中心を上げたので、flicker の seed は炎の高さのマス（1 つ北）で決まる。seed は揺れをずらすだけで見え方の約束は無い
Task 4: Ruling: deco_floor_1 をもう一度、短いひびに描き直した — 分かれたひびは記号に見えた — 違えば絵を戻す
Task 4: complete (tests: npm test green, tsc OK; 人を置いて 5 ステージを目視)
Task 5: note: 20 ステージを作業の前後で撮った。差があるのは対象の 10 ステージだけで、屋外の 10 は画素まで一致
Task 5: note: 予告の丸は柱の下に描かれるが、ふちは柱の左右でつながって見える。描く順は変えていない
Task 5: note: 暗い 6・19 は炎が輪の中心。壁の上が明るく照るのは作業の前と同じ
Task 5: Ruling: 速さは計画の Expected（develop 以下）を満たさないまま進めた。stage20 の戦闘で drawBattle 300 回の平均が develop 0.38〜0.39ms → 今 0.42〜0.43ms（配置の画面は差が揺れの中）。増分は祭壇・柱などを毎フレーム描くぶんで、1 コマ 16.7ms の 0.3% — 後ろに人が立たない物を地面に描きためる直しは、描く順の仕組みが複雑になる — 違えば祭壇と旗を地面の描きためへ移す
Task 5: Ruling: out/terrain-step1/check-maps.mjs は工程 1 より前の tile の形式を前提にしていて今の develop に使えないため、git diff develop -- assets/stages が 0 行であることで代えた（地図・legend・数値は 1 行も変えていない） — 違えば道具を直して流す
Task 5: complete (tests: test:full 1886/1886, build OK, forge validate/check_colors/ground_check OK, unittest 829 OK)
Final: Ruling: 最終レビューは Fable でなく Opus で実施 — Fable 5.2 は月の利用上限 (HTTP 429) で起動できなかった — 見落としが Fable より増える可能性
Final review: Opus の別エージェント 1 つ。Critical 0・Important 1・Minor 8
Final: fixed 床の飾り 4 種のうちほぼ 1 種しか出ない — floor-art.test「飾りは 4 種とも出て、1 種にかたよらない」RED→GREEN
Final: fixed 壁の南東の角の影の欠け — wall-art.test「角の影」RED→GREEN
Final: fixed 正面が 4 小マス以上で描画が落ちる — wall-art.test「4 小マス以上続いても描ける」RED→GREEN
Final: fixed 上の面の石が L 字の 3 マスでつながる — wall-art.test「2 マスまで」RED→GREEN
Final: fixed 明かりの輪で壁の上の面が白く光る（計画の Review Focus） — wall-art.test「明かりを弱める上の面の範囲」RED→GREEN、6・19 を撮り直して目視
Final: Ruling: 壁の上の面の明かりは 0.4 倍にした（輪の半径と中心は設計書のまま） — 計画の「輪が壁の上まで不自然に光らせない」を満たすため — 違えば WALL_TOP_LIGHT の値を変える
Final: fixed 祭壇と門の幅が 4 でないと絵がはみ出す — stand-art.test で全ステージの幅が 4 であることを確かめる（地図の検査なので最初から GREEN）
Final: fixed forge README の tile の点数、UPSTREAM.md の追記の場所
Final: fixed deco_floor_2 が塗りつぶした三角の記号に見える（飾りの偏りを直すとよく出るようになった） — 不定形の小さな欠けに描き直して書き出し
Final: Ruling: レビューが判断を保留した項目（玉座の翼の形、ゴールの丸と旗が玉座に重なる、柱の後ろの体が隠れる、予告の丸が祭壇に隠れる、床の並びが全ステージ同じ、読み込み前の毎コマ描画、古い tile-*.png）は今のままにする — 設計書・計画の決まりの範囲か、工程 3 で消す物 — 違えば各項目を直す
Final: 検査: test:full 1892/1892、build OK、tsc OK、forge validate/check_colors(0 failed)/ground_check OK、unittest 829 OK
