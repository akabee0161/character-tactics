# クラスアイコンの見直し（設計）

2026-12-15。依頼者と brainstorming で決めた。

## 目的

ニナ（ally16）の顔とマップの絵は PR #97 で本番になったが、回復のクラスアイコン `role-kaifuku.png` は仮の絵のまま残った。これを機に、仮の絵のまま残っている味方のクラスアイコンを本番の絵にする。

## 今の状態（2026-12-15 に調べた）

| アイコン | 状態 | 大きさ | 使う人 |
|---|---|---|---|
| role-tate | 本番（2026-09-12 に依頼者が追加。作り方の記録は無い） | 32px・14 色 | ロラン・ボルグ・ally14 |
| role-yumi | 本番（同上） | 32px・24 色 | イネス・ally12 |
| role-mahou | 本番（同上） | 32px・8 色 | ミスト・セラ（ally06） |
| role-monomi | 本番（同上） | 32px・11 色 | ガウ |
| role-kaifuku・yari・ono・shugo・ouen・hikou | 仮（`tools/gen-placeholder-sprites.mjs`） | 64px・2 色 | ニナ・リュカとミラ・バルド・シオン・ノエル・ピコ |
| role-teki・teki-yumi・teki-mahou | 仮（同上） | 64px・2 色 | 敵（今は画面に出していない） |

規約（README「アセットの大きさの規約」）は「16px で描き 32px で出す」だが、本番の 4 枚は 32px。2026-09-28 の規約の設計で 16px の描き直しを後回しにし、誰も描き直さなかったためにずれた。

## 決めたこと（依頼者）

- 新しく描くのは味方の仮の 6 枚。本番の 4 枚は描き直さない
- 大きさは 32px。規約を 16px から 32px に直す（本番の 4 枚と揃えるため）
- 敵のアイコンは味方の絵を使い回す
- 回復はニナの十字の杖に合わせて描く。魔法（ミスト・セラ）は今の role-mahou のまま
- ピコ（飛行）は羽の絵

## 描くもの

| アイコン | 元にするもの（character-tactics の `pixel-asset-forge/` の写し） |
|---|---|
| role-kaifuku | `assets/part/equip/staff_ally16`（ニナの杖。先は木の十字、金の帯） |
| role-yari | `assets/part/equip/spear`（リュカ・ミラ） |
| role-ono | `assets/part/equip/axe`（バルド） |
| role-shugo | `assets/part/equip/shield`（シオン） |
| role-ouen | `assets/part/equip/flag_staff`（ノエル） |
| role-hikou | 部品なし。羽 |

## 進め方の案

- **採用: ユニットの武器の部品を元に描く。** 部品と同じ形・色で 32px いっぱいに大きく描く。回復をニナの杖に合わせた方針と揃う
- 不採用: クラスの印として自由に描く。回復の方針と食い違う
- 不採用: 部品をそのまま拡大する。部品は太さ 1〜2px の線なので、拡大してもアイコンとして貧弱

## 描き方（Claude の判断）

- 描く場所は character-tactics の中の pixel-asset-forge の写し（`pixel-asset-forge/assets/item/`）。部品が写しにしか無いため。forge 本体へ戻すのはこの作業の範囲外
- item 型を 32px で使う（`# size: 32x32`）。新しい型は作らない。輪郭は全周 1px、色は武器専用の用途の色（`palette/uses/item.json`）。足りない色は用途の色を足す。羽は新しい用途の色を足す
- 32px の余白などの細かい決まりは最初の role-kaifuku で固め、item の SPEC に書く
- 色は forge のパレットを使う。本番の 4 枚はパレット外の色なので、色味が少し違って見えうる。最初の 1 枚で本番の 4 枚と並べて見せる

## 順番と確認の流れ

1. kaifuku → yari → ono → shugo → ouen → hikou の順
2. 1 枚ごとに、描く前に候補のページ（元の部品・本番の 4 枚・ゲームの大きさ 32px を並べる）を Artifact で見せ、依頼者が選ぶ。羽は羽根 1 枚の案と翼の案を出す
3. 選ばれた候補を仕上げる。forge の確認の道具で落ちたら道具に従って直し、完成品だけ見せる
4. 仕上げた絵は、仮の絵との前後と一緒に見せ、承認を受けてから書き出し（`assets/images/role-*.png`）とコミットをする
5. 6 枚が揃ったら:
   - 敵の JSON の `role` を味方の PNG に向ける（teki → role-tate、teki-yumi → role-yumi、teki-mahou → role-mahou）。仮の PNG 3 枚を消す
   - 生成器 `tools/gen-placeholder-sprites.mjs` の `ROLES` から行を消す（生成器自体は、味方のマップの仮の絵に使うので残す）
   - README の規約（役割アイコン 32px）と「仮の絵の作り直し」、写しの item の SPEC（解像度）を直す
   - HANDOVER.md の進捗の欄を直す
6. npm test・npm run build・pixel-asset-forge の unittest を流す

## 範囲外

- 本番の 4 枚の描き直し
- ピコのマップの絵
- forge 本体（`~/workspace/pixel-asset-forge`）への反映

## 作業の場所

ブランチは origin/develop から `feat/role-icons`。push と PR（develop 宛）は依頼者が言ったときだけ。
