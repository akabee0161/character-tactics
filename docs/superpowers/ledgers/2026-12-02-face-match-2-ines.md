# SDD ledger — plan: docs/superpowers/plans/2026-12-02-face-match-2-ines.md
Pre-flight: Task 2 produces head_ines/cloth_ines と orders; Task 4 consumes (部品を足す). 衝突なし。
Task 1: Ruling: Native（私が全 Task を実装し最後に最終レビューのエージェント）。push・PR・マージは依頼者の合図を待つ。絵を変える Task 3・4 は依頼者の指示を待って進む — 依頼者の決まり — 代償: 待ち時間
Task 2: Ruling: 芯から頭巾（hair_violet_*）とピアス（earring_*）を切り出すと、組んだ 32 コマの画素は前と同じ（rowdiffs 0）で compose --check も 0 だが、unit_rules が body_check 40 件・height_check 32 件（背丈 21px。芯の上端が y=10 になる）・part_outline 2 件（cloth_ines・head_ines down の輪郭の欠け）で落ちる。見た目を変えずには通せない（頭巾が芯の頭の外形を作っていた）ので、計画どおり Task 2 ではコミットせず、Task 4 の頭巾の描き直し（芯に頭の外形を戻す・部品の輪郭を閉じる）と一緒にする。切り出しの結果は作業ツリーに残す（スクリプト scratchpad/ines_cut.py、前のコマは scratchpad/ines_before/）— 代償: Task 4 まで 1 つのコミットにならない
Task 3: Step 1〜2 完了。色の候補（測定済み HARD 0。矢筒も 0 件。赤の明と中は #e8648f だと WARN だったので #f27ba2 に直した）: 髪 #ffdde2/#f6b4c0/#d98ea2、赤 #f27ba2/#d84878/#a8305c、矢筒 #9a6652/#7a4a3c/#4a2c22。赤枠ページを Artifact で見せて指示待ち
Task 2: complete（Ruling 修正: 芯に頭の外形を戻して通した。頭巾の内側を肌で埋め、ピアスの穴を埋め、4 近傍で輪郭を閉じた。組んだ 32 コマは前と画素まで同じ、compose --check 0、unit_rules 0、validate 0）。色見本は palette に追加済み（未コミット、Task 4 の頭巾でコミット）
Task 4 Step 1: 頭巾（head_ines）を赤にした（色見本 carmine_*・用途 bandana_carmine_* を palette に追加、正面の左右下端の影 2 画素を輪郭に）。unit_rules 0・compose 0。依頼者の OK 待ち（未コミット）。次は髪（前と後ろ）
Task 4 Step 1（髪）: 前 hair_ines（down/up/left/right）と後ろ hair_ines_back（down/left/right）を生成（scratchpad/ines_hair_gen.py の SHAPES）、compose・checks に配線。頭巾の正面 y13 のピンチ跡（ピアス）を左右 3 画素ずつ足して埋めた（head_cover_check のため）。unit_rules 0・validate 0。依頼者の OK 待ち（未コミット）。次は襟巻き
Task 4（頭巾・髪の作り直し）: 前回の絵は頭巾が頭を覆いすぎ髪が塊でおかしかったので、ユナ（ally12）と同じ作りに作り直した。芯の頭をユナの芯の頭に揃え（y6〜14、y15・16 は胴の幅に合わせる）、目は eye/E0 の部品、頭巾は頭に沿った小さい形（scratchpad/ines_redo.py）、髪は ines_hair_gen.py の SHAPES。Ruling: ピアスは髪が耳を覆い頬の点にしか見えなくなったので外した（部品ファイルと compose・checks から削除。ISSUES の行は完了として消す）— 顔でも小さく見える程度 — 代償: 依頼者が欲しければ装飾品の部品として足し直す。unit_rules 0・validate 0。依頼者の OK 待ち（未コミット）
Task 4（前髪）: 依頼者の指示で、頭巾を外した髪だけの状態で前髪をぱっつんでなく作った（正面は x15〜16 で分け左右へ流す。横は前髪が顔の前へ、後ろは前髪なし）。頭巾はこの髪が OK になってからもっと小さくして足し直す。unit_rules 0。依頼者の OK 待ち（未コミット）
Task 4（髪の長さ）: 依頼者の指示で、髪の長さを肩の少し下（y19 まで）に短くした。左右の手のあたりの房（前の部品の左右の房）は残して長さだけ調整。unit_rules 0。依頼者の OK 待ち（未コミット）
Task 4（横の後ろ髪）: 依頼者の指示で、左右（横向き）の後ろ髪を、頭の髪から続くようにした。体の奥に別の部品として横へはみ出していた後ろ髪（hair_ines_back の left/right）をやめ、前の部品の髪の続きとして背中側へ垂らした（y15〜19、x17〜20）。unit_rules 0。依頼者の OK 待ち（未コミット）
Task 4（頭巾の描き直し・2 回目）: 依頼者が承認した赤枠どおり、頭の上 4 段＋耳の上から後頭部へ回る帯＋結び目と垂れる端で描いた（ines_redo.py の HOOD）。head_cover_check のため、正面 (9,11)(22,11)・後ろ (9,10)(22,10) に輪郭を足し、後ろの垂れる端は y12〜13 の 2 段（頭より細い所は縁に数えない決まりで、y13 以下を太くすると縁になり髪が落ちる）。unit_rules 0。依頼者の OK 待ち（未コミット）。次は襟巻き・矢筒
Task 4（バンダナ A・B）: 認識合わせ（前の縁は水平・横の縁はこめかみ上から耳の後ろへ斜め・結び目は短い。長い端も描いてよい）のあと、依頼者が A・B 両方を描くよう指示。ines_hood_gen.py（A/B）。B は head_cover_check のため、端を下へ細くし y20 までにした（太いまま長くすると縁になり髪が落ちる）。A・B とも unit_rules 0。作業ツリーは A。依頼者の選択待ち（未コミット）
Task 4（三角巾）: 認識合わせ（三角巾の形・頭より少しだけ大きい・横は後ろ上に尖った角・後ろは逆三角形・結び目は首の下で髪に隠れるので描かない・横向きだけ耳の後ろを通りあごの 1 画素上で止まる細い線）と赤枠の承認どおりに描いた（ines_hood_gen.py。A/B の結び目・端の案は取りやめ）。head_cover_check のため、後ろ向きの縁の行に髪の輪郭と同じ位置の輪郭を足した。unit_rules 0・compose --check 0・validate 0。依頼者の OK 待ち（未コミット）。次は襟巻き・矢筒
Task 4（三角巾の直し）: 依頼者の指示で、正面は左右の角をなくし（下の縁だけ左右に 1 画素広げ、縁の幅に髪の輪郭を収める輪郭を 2 画素足した）、後ろ向きは横の黒い 1 画素をなくし（髪を頭の幅に収めた）、左右は細い線をやめて三角巾の本体だけにした（線は輪郭込みで 3 画素幅になり、本体と分けて見せると耳・髪とぶつかる。依頼者が『分かりにくければ本体だけ』と許可）。unit_rules 0・compose --check 0。依頼者の OK 待ち（未コミット）
Task 4（三角巾の再直し）: 依頼者の指示。後ろ向きの髪の幅を正面と同じ（x10〜21）に戻した（前回は確認の道具の都合で狭めていた。三角巾の下の縁の幅を正面と同じにして、縁の行 y10 の両端に髪の輪郭と同じ位置の輪郭を 2 画素足して通した）。左右は三角巾の下へ垂れる部分を 4 段から 2 段に。unit_rules 0・compose --check 0。依頼者の OK 待ち（未コミット）
Task 4（耳の横の線）: 依頼者の指示で、三角巾の輪郭は変えずに、左右へ耳の横を通る 1 画素幅の線（部品 cloth_ines の left/right、種類 ornament の用途の色 tie_carmine_*、3 画素、y11〜13）を足した。髪の手前・三角巾の奥。part_outline のため、cloth 種類でなく ornament（芯の上の縁は輪郭なしでよい）にした。unit_rules 0・compose --check 0。依頼者の OK 待ち（未コミット）。次は襟巻き・矢筒
Task 4（耳の横の線・2 案）: 依頼者の指示で、案 1=赤い線＋黒い輪郭、案 2=黒い線だけ（contour の 3 画素）を試した。どちらも unit_rules 0。作業ツリーは案 2。依頼者の選択待ち（未コミット）。ines_strap_gen.py V1|V2
Task 4（線のつなぎ目）: 依頼者が案 1（赤い線＋黒い輪郭）を選び、三角巾と線のつなぎ目の黒線を消す指示。線を別部品でなく三角巾の部品（head_ines の left/right）に含め（赤い面をつなげ）、つなぎ目の黒線をなくした。別部品 cloth_ines と用途の色 tie_carmine_* は不要になった（コミット前に palette から消す）。unit_rules 0・compose --check 0。依頼者の OK 待ち（未コミット）
Task 4（案 1 に戻して 1 画素）: 前回の『つなぎ目の黒線を消す』の解釈が誤りだった（青枠は前の縁の下の髪の 1 画素。三角巾と線の接続部ではなかった）。依頼者の指示で案 1（赤い線＋黒い輪郭の別部品）に戻し、左の (11,9)・右の (20,9) の髪の 1 画素を黒（三角巾の部品の輪郭）にした。unit_rules 0。依頼者の OK 待ち（未コミット）
Task 4（耳の横の線の却下）: 依頼者が耳の横の線を却下。別部品の線（cloth_ines の left/right）と用途の色 tie_carmine_* を取り除き、三角巾の本体だけで描き直した。前の縁の下の髪の 1 画素の黒（左 (11,9)・右 (20,9)）は残した。unit_rules 0・compose --check 0・validate 0。依頼者の OK 待ち（未コミット）。次は襟巻き・矢筒
Task 4（角の 1 画素）: 依頼者の指示（黒枠の箇所をバンダナの色に）。左向きの三角巾の前の縁の左下の角の黒い 1 画素 (11,8) を赤にした（右は対称の (20,8)）。画像だけでは位置が確定せず、私が (11,8) と判断した（代償: 違う画素なら 1 画素の指定で直す）。unit_rules 0・compose --check 0・validate 0。依頼者の OK 待ち（未コミット）
Task 4（弓の位置）: 依頼者の指示で、正面の右目の下に弓の黒い輪郭が続く干渉を直す 2 案（案 A: 弓一式を右へ 2 画素、案 B: 下へ 1 画素）を作った。ユナと共有の弓・矢・拳は変えず、イネス用の写し（equip/bow_ines・equip/arrow_ines・fist/ines_bow）を down・up の compose だけに使った（up は x を反転）。A・B とも unit_rules 0。作業ツリーは動かす前の状態に戻してある（選んでもらってから反映）。ユナも直すかは依頼者に確認
Task 4（弓を下へ 1 画素）: 依頼者の希望と私の推奨が案 B（下へ 1 画素）で一致。イネス用の写し（equip/bow_ines・equip/arrow_ines・fist/ines_bow、down・up のみ）を反映した。ユナは変えていない。ユナも直すかは依頼者に未確認。unit_rules 0・compose --check 0・validate 0（未コミット）
Task 4（襟巻き・矢筒）: 承認された赤枠（筒の上限は肩の少し下 y16・羽根は肩の高さまで・傾きは緩やか・体のほうへ寄せる）どおりに描いた（ines_quiver_gen.py。部品 quiver_ines=cloth と ornament_ines=襟巻き＋紐、用途の色 muffler_carmine_*・strap_cocoa_* を追加）。正面の筒は髪の房の陰で下のほうだけ見える。unit_rules 0・compose --check 0・validate 0。依頼者の OK 待ち（未コミット）
Task 4・5: complete（依頼者が襟巻き・矢筒まで OK。書き出し 3 段後 git status assets/images は ines-map.png だけ。check_colors は前後とも 12 件落ち=杖の敵、ground_check ok、validate・compose --check・unit_rules 0。SPEC にイネスの節、ISSUES のピアスを消しユナの弓と目の干渉を追記）
Task 6: complete（npm run build 0・forge unittest 824 件 OK・npm run unit-view 0（ines-map.png OK、かぶり最大 0）・npm test 58 ファイル 1376 件 passed・face.png 34 枚の SHA-256 は作業前と同じ）
Final: fixed I-1 使っていない用途の色 6 つ（hair_violet_*・earring_*）を palette から消した — validate の新しい note が消えた
Final: fixed I-2 SPEC のイネスの古い記述（ユナの節の矢筒・共有の記述、芯に髪・被り物が入っている記述、eyes の記述、正面の矢筒の位置の説明）を今の状態に直した — 文書のみ
Final: fixed M-1 quiver_cocoa_* の説明から「紐」を消した
Final: Ruling: 正面の矢筒は後ろ向きの左右反転より 2 画素外側にある（反転だと体にすべて隠れるので見えるように外へ寄せた。依頼者は「もう少し体のほうへ」と言ったあと、この位置を OK とした）— SPEC に理由を書いた — 代償: 反転位置にしたければ 2 画素動かす
Final: minor (deferred): なし
Final review: opus の別セッションのレビュー済み。Critical なし、Important 2 件・Minor 1 件を直した
Task 7（ユナの弓）: 依頼者の指示（ユナにも 1 画素下げる修正）。ユナ（ally12）の正面・後ろ向きの弓・矢・拳をイネスと同じ写し（equip/bow_ines・equip/arrow_ines・fist/ines_bow）に付け替えた（64 層）。共有の equip/bow・equip/arrow・fist/ines は弓の敵 3 体も使うので変えていない。書き出し後 git status assets/images は ally12-map.png だけ（ines-map.png は前のコミットのまま）。unit_rules（ally12・ines）0・compose --check（ally12・弓の敵 3 体）0・validate 0・unittest 824 OK・npm run build 0・unit-view ally12 OK・npm test 1376 passed。SPEC・ISSUES（ユナの行を消した）・HANDOVER を直した
Task 8（左向きの弓を手前へ）: 依頼者が「弓を持つ左手は体の手前の手」と指摘し、赤枠（Artifact）で案を見せて OK を受けた（承認済みの重なり順のうち、左向きの弓・弓の拳だけを体の手前へ。矢・矢の拳は奥のまま）。イネス・ユナの compose/checks の left を「矢・矢の拳・（奥側の部品）・芯・…・頭・弓・弓の拳」にし、fist/ines/bow_hand_left_*（6 状態）の左上 1 画素を中 b にした（右向きの手前の手と同じ付け方）。unit_rules 0・compose --check 0・validate 0・forge unittest 824 件 OK・unit-view 0。書き出し 3 段後 git status assets/images は ines-map.png・ally12-map.png だけ。左向き 8 コマが変わる（拳 1 画素、idle2 は +4、atk_draw は +7、atk_hit は +10 の弦の画素）
