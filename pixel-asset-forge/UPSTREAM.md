# UPSTREAM

このフォルダは pixel-asset-forge のコピーで、このゲーム専用に自由に直してよい。

- コピー元: https://github.com/akabee0161/pixel-asset-forge.git
- commit: 00ef131ef16dd27ce4c1d63f36eca6075022e0b3
- コピーした日: 2026-09-30

forge 本体も並行して開発が続く。forge の改善をこちらへ取り込む仕組みは無く、要るものはその都度手で持ってくる。

## forge に戻す候補

ここでエンジン・規約・道具を直したら、何を・なぜ直したかを1行足す。
PR #15〜#19 は、2026-12-31 に戻した分。「戻さない（ゲームの絵）」は、forge の `docs/2026-12-30-backport-from-games-spec.md`「入れないもの」による。

- `tools/item_check.py`: N×N（16px・32px）の正方形に広げ、対称でない物（chest・axe・flag・shield・shield_plate・wing）を `NOT_SYMMETRIC` に入れた。役割アイコンを 32px の item で描くため（2026-12-15） → forge に戻した（PR #15。対称でない物の名前は `checks/item_not_symmetric.json` に置く。役割アイコンの決まりも `types/item/SPEC.md` に入れた。アイコンの絵は戻さない）
- `tools/export.py`: 書き出し先がシンボリックリンクなら止める（`copyfile` がリンクをたどってフォルダの外を上書きしないように）。`build/` を消せないときは描き直す前に `FAIL` で止める（残った古い PNG を書き出さないように）。テストは `tests/test_export.py` に2件（character-tactics の PR の CodeRabbit の指摘、2026-09-30）→ forge に戻した（PR #11）
- `tools/sheet_gif.py`（新規）: unit のシート定義から状態ごとの GIF（4方向を横並び、拡大と等倍）を作る。静止画のシートでは攻撃の動きの違和感が分からなかったため（依頼者の要望、2026-10-01）。テストは `tests/test_sheet_gif.py`。README 2.7・CLAUDE.md に案内 → forge に戻した（PR #11）
- `ISSUES.md`: 「行の長さがそろわないグリッドを回転すると `IndexError` で止まる」（`gridfile.py`）の課題を足した → forge に戻した（PR #11。forge の `ISSUES.md` にも同じ課題を足した）
- `types/item/SPEC.md`（新規）と `assets/item/sword.txt`・`bow.txt`（新規）: item 型の規約が無く、剣・弓のアイコンを描くのに合わせて実測値から規約を作った（向きは右上が先端の45°、形は軸について対称、素材ごとの色の割り当て）。`README.md` の表と `ISSUES.md` の該当行も直した（character-tactics の issue #23 の3番目、2026-10-02）→ forge に戻した（PR #11。`types/item/SPEC.md`・剣・弓・`item_check.py`）
- `assets/unit/roran/`（23コマ）と `types/unit/SPEC.md`: ロランの剣の鍔を木、柄頭を赤い宝石にして item の剣（`assets/item/sword.txt`）に色を揃えた。鍔と柄頭に専用の文字（`G H J R`）を割り当て、`# map:` 行で色を切り替えた。SPEC に剣の色・平らな切っ先・持ち物の専用の文字の規約を足した。`ISSUES.md` と `types/item/SPEC.md` の色の命名の整理の時期も直した（character-tactics の issue #23 の4番目、2026-10-03）→ forge に戻した（PR #12。サンプルのロランを部品で組んだものに差し替えた中に入っている。item の剣の色は PR #11）
- `ISSUES.md`: 「アセットのテキストとビルドをゲームリポジトリへ移設する」「タイルの受け渡し方が未定」の2行を消した（移設が済んだため。pixel-asset-forge の移設の issue は 2026-09-30 に閉じた）→ 戻していない（forge の `ISSUES.md` の同じ2行は、forge 側の課題として残したまま）
- `tools/unit_check.py`（新規）・`tests/test_unit_check.py`: unit の脚の中心と、同じ向きの `base` から増えた輪郭の切れ目を確かめる（自己チェック①）。README 2.7・CLAUDE.md に案内（character-tactics のユニットを描く標準のワークフロー、2026-10-04）→ forge に戻した（PR #12）
- `tools/compose.py`（新規）・`tests/test_compose.py`: 素体と部品（髪・かぶり物・武器）を前後の順番で重ねて unit のコマを組み立てる。設定は `compose/<unit>.json`。README 2.7・CLAUDE.md に案内（同、2026-10-04）→ forge に戻した（PR #12）
- `tools/present.py`・`tools/face_down.py`（新規）・`tests/test_present_face_down.py`: 案を並べて見せる画像を作る、拡大された顔を元の画素に戻す。ロランとイネスの作業で2回作った使い捨てをまとめた（同、2026-10-04）→ forge に戻した（PR #11）
- `tools/unit_picker.py`・`tools/unit_picker.html`（新規）・`tests/test_unit_picker.py`: unit の部品の案を組み合わせて選ぶページを書き出す。全部の組み合わせを `compose.py` の規則で組み立てて埋め込み、4方向・ゲームの大きさ・部品だけ・見本との比較・一覧で見せる。ロランの顔の `compose_face.py --html` と同じ考え。部品を一括で作るときの必須の道具（依頼者の判断、ガウの CP1、2026-10-04）。README 2.7・CLAUDE.md・SPEC の「描く手順」に案内 → forge に戻した（PR #12）
- `types/unit/SPEC.md`: 「描く手順」（確認ポイント CP0〜CP4 と自己チェック①②③）と、部品・組み立ての設定ファイルの配置を足した。`CLAUDE.md` の原則にも案内（同、2026-10-04）→ forge に戻した（PR #12）
- 方針を確かめる道具（2026-10-16〜17。character-tactics の `docs/superpowers/specs/2026-10-16-policy-check-tools-design.md`）: スマホで見る画像 `tools/phone_sheet.py`、item の対称 `tools/item_check.py`、`validate.py` の unit の派生の禁止、`tilemap.py --unplaced`、テストが `assets/` を読まない `tests/test_no_live_assets.py`（PR 1）。ユニットごとの設定ファイル `checks/<ユニット>.json` と読み込み `tools/unit_config.py`、入口 `tools/unit_rules.py`、確認 `order_check`・`blade_height`・`still_check`・`height_check`・`tip_check`・`part_chars`・`eye_check`・`part_outline`・`fist_check`（PR 2）。`body_check.py` の `--hanging`・`--no-protrusion` と外とつながらない穴、`unit_check.py` の `--core`。テストは `tests/test_<道具>.py` と `tests/unit_fixture.py` → forge に戻した（`item_check.py`・`validate.py` の unit の派生の禁止・`tilemap.py --unplaced`・`test_no_live_assets.py` は PR #11。`phone_sheet.py`・`unit_config.py`・`unit_rules.py`・各確認の道具・`body_check.py` と `unit_check.py` の追加の引数は PR #12）
- 部品で組むユニットの確かめ（D 敵の組み直し 2回目、2026-11-03〜04。character-tactics の `docs/superpowers/specs/2026-11-03-enemy-rebuild-2-design.md`・台帳 `docs/superpowers/ledgers/2026-11-03-enemy-rebuild-2.md`）: `weapon_check.py` の `--no-presence`（部品で組むユニットは武器と手が見えるかを見ない。`unit_rules.py` が渡し、設定の `hidden` はやめた）と、斜めの柄の拳の先の切れ端を柄に数える判定、`part_outline.py` が前と後ろに分けた髪の分け目を通す判定、新しい `head_cover_check.py`（被り物は髪より大きく）・`far_fist_check.py`（体の奥で握る拳は影の色）。どれも `tests/` にテストがある → forge に戻した（PR #12）
- 胴のはみ出しの確認をやめた（D 敵の組み直し 3回目、2026-11-05。台帳 character-tactics の `docs/superpowers/ledgers/2026-11-05-enemy-rebuild-3.md`）: `tools/unit_rules.py` の `PROTRUSION_BODIES` を `()` にし、`body_check.py` の「はみ出し」を男女とも掛けない（袖の名残を見つける確認で、敵の袖を消し終えたため。`body_check.py` のコードは残す）→ forge に戻した（PR #12。`PROTRUSION_BODIES` は `()`）
- 敵の絵（2026-11-11。台帳 character-tactics の `docs/superpowers/ledgers/2026-11-11-enemy-art.md`）: `tools/enemy_build.py` の `shield`・`bow`・`staff` の型。新しい 8 体（盾持ち 2・弓兵 3・まじない師 3）の `compose/{shield,bow,staff}-*.json` と `checks/`。描き足した部品（盾 `assets/part/equip/shield/enemy_male/`、拳 `assets/part/fist/enemy_female/{bow,arrow,staff}_hand_*`。どれもロラン・イネス・ミストの部品の色を換えた写し）。`tools/enemy_gallery.py` の `--first` → 戻さない（forge の `docs/2026-12-09-backport-from-character-tactics-spec.md`「入れないもの」: 敵のレシピと型・ゲームのアセット）
- ボルグ（2026-11-22）: `types/unit/SPEC.md` に「入力がイラストのときの設定シート」（illust-asset-forge の顔と全身絵から段階 0 を作る標準）と「脚に着ける物は芯の脚に描く」の決まり、ボルグの節を足した。`CLAUDE.md` に案内。色見本 `auburn_*`・`plate_*` と用途の色 `hair_auburn_*`・`armor_grey_*`・`armor_gold_*`。ロランの攻撃のコマの盾の拳を base の位置に戻した（`assets/part/fist/roran/shield_hand_{down,up}_atk_{wind,hit}`。盾持ちの敵 2 体も同じ部品）→ SPEC の2節（入力がイラストのときの設定シート・脚に着ける物）とロランの盾の拳は forge に戻した（PR #12）。ボルグの節・色見本・用途の色は戻さない（forge の `docs/2026-12-09-backport-from-character-tactics-spec.md`「入れないもの」: ゲームのアセット）
- 各ステージのタイル（2026-11-12。台帳 character-tactics の `docs/superpowers/ledgers/2026-11-12-stage-tiles.md`）: tile の家族 6 つ（川原・石切り場・城壁・関所・野営地・塔と城内の物）。`types/tile/SPEC.md` の「セット構成」と「32px の物のセットの決めごと」、`layouts/{riverside,quarry,fortress,fortress_gate,checkpoint,camp,tower,hall}.txt`、`palette/uses/tile.json` の `magic_*`。色見本は足していない → 戻さない（forge の `docs/2026-12-09-backport-from-character-tactics-spec.md`「入れないもの」: tile の SPEC に足した節・`layouts/`・`sets/`）
- `tools/unit_picker.py`・`tests/test_unit_picker.py`: 層に `keep`（compose.py と同じ。拳の輪郭を握る柄の上に描かない）を書けるようにし、`layers` を向きごとに書けるようにした（全部の向きを書く）。向きごとに盾と拳の重なり順が違う、拳を持つユニット（剣と盾など）の組み合わせを選ぶページに必要（ボルグの作り直しの CP1、2026-11-23）→ forge に戻した（PR #12）
- 記録に無かったが forge に戻したもの:
  - パレットを色見本（`palette/swatches.json`）・種類（`kinds.json`）・用途の色（`uses/*.json`）の3つに分ける仕組みと、`tools/palette.py`・`tools/palette_migrate.py`、これに合わせた `gridfile.py`・`validate.py`・`check_colors.py`・`probe_colors.py`（PR #10）
  - `tools/sheet.py`: `# frames:` の宣言で列数を検査する、足の行を `frame - 2` にして 48px のコマに対応する、左右の中心は測らない。待機の2コマ目を `breathe` から `idle2` に改名（PR #11）
  - `tools/frame_io.py`（コマの読み書き。`enemy_build.py` から入れる道具が使う分だけ）・`tools/compose_page.py`・`tools/reorder.py`・`tools/unit_scale.py`・女性の素体（`types/unit/base/female_*`。forge には男性だけだった）・`validate.py` の部品と素体の色の決まり・unit の SPEC の部品の規約（PR #12）
- 記録に無く、forge に戻さないと決めたもの（forge の `docs/2026-12-09-backport-from-character-tactics-spec.md`「入れないもの」）: `anim_compare.py`・`ground_check.py`・`layers.py`・`cut_layers.py`・`parts_export.py`・`gen/`、ロラン以外のユニットと部品・`sheets/`・`compose/`・`checks/`、`docs/palette-migration.json`

- 屋外の地形（地形の見た目 工程 1、2026-12-25）: `stand` 型（`types/stand/SPEC.md`・`palette/uses/stand.json`・`tools/palette.py` の `TYPES`）、`assets/stand/{tree,bush,boulder}_*`、`assets/tile/` の地面とふち（`grass*`・`dirt_*`・`gravel_*`・`gravel_wet_*`・`water_*`・`ford_*`・`undergrowth_*`・`fringe_grass_*`・`shore_mud_fresh_*`・`deco_grass_*`）、`layouts/outdoor.txt`。草・明るい草・草のふち・飾り・川岸・木・茂みの文字グリッドと使っている色は big-fish-journey の `pixel-asset-forge/`（コミット `99ee5f9`）から写した → `stand` 型と決まり、見本（木 3・茂み 3・岩 2 と、草・明るい草・草のふち・土・川・浅瀬・川岸・草の飾り、`layouts/outdoor.txt`）は forge に戻した（PR #17）。残りの絵（砂利・下草など）は戻さない（ゲームの絵）
- `assets/tile/` に屋内の床・壁・じゅうたん・石橋の絵（`floor_{0,1,2}_*`・`floor_joint_*`・`deco_floor_*`・`floor_edge_*`・`bridge_side`・`carpet_*`・`magic_ring_*`・`wall_*`）と、`layouts/indoor.txt`・石と床の中間の色見本を足した（地形の見た目の工程 2、2026-12-25） → 戻さない（ゲームの絵）
- `assets/stand/` に屋内と砦の立つ物（柱・燭台・祭壇 2 通り・玉座・門・見張り台・旗）と色見本 `gold_dark` を足した（地形の見た目の工程 2、2026-12-25） → 戻さない（ゲームの絵）
- `assets/stand/` に建物と野営地の立つ物（村 2・家 2・柵・外柵 2・テント 2・たき火・ランプ・石材 3）を足した（地形の見た目の工程 3、2026-12-25） → 家 1 点（`house_w`）は見本として forge に戻した（PR #17）。残りは戻さない（ゲームの絵）
- `assets/tile/` に崖の絵（`cliff_top_*`・`cliff_high_*`・`cliff_base_*`・`cliff_low_*`・`cliff_end_*`）を足した（地形の見た目の工程 3、2026-12-25） → 上の面と正面に分ける考え方だけを forge に戻した（PR #17）。絵は戻さない（ゲームの絵）

## forge から持ってきたもの

コピーした後に forge で直され、手でこちらへ持ってきたもの。ゲームの開発が終わって差分を見るとき、ここにあるものはゲーム側の改善ではない。

- forge `95c2501`（[pixel-asset-forge#9](https://github.com/akabee0161/pixel-asset-forge/pull/9) の squash マージ）: Python を 3.14 前提にし uv で venv を作る手順とインストール手順へのリンク（`README.md`・`CLAUDE.md`）、Pillow の下限を 12.3.0 に（`requirements.txt`）、`ISSUES.md` の更新（3.10 の課題を消し、`RiverDerivationTest` の課題を足す）
- forge `ad734ee`・`82162a5`: ここで作った `tools/export.py`（と `tests/test_export.py`）を forge が取り込み、README 2.10・CLAUDE.md に案内を足した。`new-game` スキルの手順が forge の main だけで動くよう、ゲームの開発の終わりを待たずに戻した（依頼者の判断、2026-09-30）。あわせて `probe_colors.py --pairs` の課題2件を `ISSUES.md` に足した

## ゲーム側だけの変更

forge に戻さない、コピーだからこそ要る変更。

- `README.md`「1. セットアップ」: ゲームリポジトリでは `pixel-asset-forge/` に `cd` してから実行する、という注意書き
- `gen/enemy/` を消した: このゲームで作った敵の生成スクリプトで、forge には無い。敵を部品で組み直し終え、使わなくなったため（D 敵の組み直し 3回目、2026-11-05）
- `tools/export.py`: `build()` の最後に `enemy_build.py --all`（敵のシート）を足した（`enemy/` にレシピが無いコピーでは呼ばない）。`build/` を空にした後に敵のシートが無く、`../sprites.json` の敵の行で何もコピーせずに止まっていたため（2026-12-06、ミストの書き出しで発生）
- `palette/swatches.json`・`palette/uses/*.json`: 色見本 `metal_*` を `gold_*` に、unit・item の用途の色（刃・兜・盾・矢尻・弦・襟）が指す `stone_*` を同じ色の `steel_*` に付け替えた（色の値は同じで、書き出した PNG は変わらない。tile の石は `stone_*` のまま）。刃が `stone`、盾が `metal` と、名前と見た目が逆だったため（2026-12-06）。forge のサンプルにも入れた（PR 1 = PR #10）

## ゲームの開発が終わったら

上の候補と、このフォルダを足したコミットからの差分を材料に、forge の issue を出す。
差分は `git diff $(git log --format=%H --diff-filter=A -1 -- pixel-asset-forge/UPSTREAM.md) -- pixel-asset-forge/` で見られる。
取り込むときに、そのまま採用するか、抽象化してから入れるかを1件ずつ決める。
