# 地形の見た目 工程 2（砦と屋内） Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 床・壁・柱・燭台・じゅうたん・祭壇・玉座・門・見張り台・石橋を、承認された見本の見え方に描き直す。

**Architecture:** 工程 1 の仕組みに乗せる。床と壁は `groundLayers` が返す 16px の小マスの絵、柱などは `standsOf` が返すはみ出す物にする。壁は新しい `wall-art.ts` が、まわりのマスから「上の面」と「正面」に分ける。壁ぎわの影だけは絵でなく、描きための最後に半透明で重ねる。

**Tech Stack:** TypeScript・Canvas2D・Vitest、`pixel-asset-forge`（Python 3.14）

**Spec:** `docs/superpowers/specs/2026-12-25-terrain-look-design.md`

対象のステージは 2・6・9・10・11・15・17・18・19・20。村・家・柵・テント・たき火・ランプ・崖は工程 3 で、今の絵のまま残す。

## Global Constraints

- `mapRows`・`legend`（`walkable`・`speed`・`light`）・敵の位置・数値は変えない。明かりは輪の半径を変えず、中心だけを動かす
- 魔法陣の線の絵は変えない。背景の床だけを透明にする
- 絵の正は forge の文字グリッド。PNG を直接描かない。`tile` 型は 16×16、`stand` 型は背景が透明で幅は偶数、絵の下から 5 行目＝根元のマスの下の端
- 新しい床・壁は等倍で描く。小マスは 16px、1 マス（32px）＝ 2×2 小マス
- どの絵になるかは地図とマスの番号だけで決める（`Math.random` を使わない）
- すぐ北に人が立てるマスの物は、マスの上へのはみ出しを 16px までにする
- 描く順は工程 1 のまま変えない: 地面 → 明るいステージの地面の印 → 物と体 → 暗い膜 → ユニットの印
- 描画コード（Canvas2D）にはユニットテストを書かない。選ぶ規則の純粋な関数に書く
- 古い画像 `tile-*.png` は消さない（消すのは工程 3）
- `main` に出すのは工程 3 が終わってから。push・PR は依頼者の指示があったときだけ
- コミットは Conventional Commits + 日本語。モデル名を書かない。コミットの前に `/verify`（文書・テストだけのコミットは除く）
- Safety Net が python の heredoc や変数で渡すスクリプトを止めるので、スクリプトはファイルに書いて絶対パスで流す

## 参考にする物

- **見え方の合格の基準は `out/terrain-mock/shots/stage20-new-battle.png`**（git 管理外）。ほかのステージも、床・壁・柱はこの絵と同じ石に見えること
- 見本の絵の作り方 `out/terrain-mock/art.py`（`pillar`・`candelabra`・`altar`・`banner`・`hall`）。寸法・段の数・色の並びの手本に使う。1 枚絵なので、そのまま切り出さず部品に描き直す
- 撮影の道具 `out/terrain-step1/`（`shoot.ts`・`harness.ts`・`check-maps.mjs`）。使い方は `CHROME=/home/ubuntu/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome npx vite-node out/terrain-step1/shoot.ts -- <台本.json> <出力フォルダ>`（絶対パス）。台本は `[{"name":"20","stage":"stage20","fight":5}]`、人を置くのは `"place":[{"x":..,"y":..}]`
- 壁の規則を全ステージで試した結果 `out/terrain-review/wall.mjs`（`node` で流すと、上の面 `T` と正面 `F` の地図が出る）

## Review Focus

- **ステージ 20 のボスの予告の丸（半径 48px）が柱に重なる**: 丸は柱の下に描かれる。丸のふちが見え、どこが危ないか分かる → Task 5 の撮影
- **壁のすぐ下・柱のすぐ後ろに人が立つ**: 頭と HP バーが見え、影で体が暗くならない（影は地面だけにかける）→ Task 3 の順番、Task 4 のテストと撮影
- **村のマス（9・11・17、今の絵のまま）が壁ぎわにある**: 村にも影がかかり、影が途切れない → Task 3
- **暗い 6・19**: 燭台の炎が明かりの中心にあり、輪が壁の上まで不自然に光らせない → Task 4 のテスト、Task 5 の撮影
- **`legend` の無いステージ（テスト用）**: 単色で描き、落ちない → Task 3 のテスト

---

### Task 1: forge に床・壁・じゅうたん・石橋の絵を足す

**Files:**
- Create: `pixel-asset-forge/assets/tile/` の下の表の絵、`pixel-asset-forge/layouts/indoor.txt`
- Modify: `pixel-asset-forge/palette/swatches.json`・`uses/tile.json`、`pixel-asset-forge/types/tile/SPEC.md`、`pixel-asset-forge/UPSTREAM.md`、`sprites.json`、`ground-tiles.json`
- Create（書き出し）: `assets/images/ground-*.png`

**Interfaces:**
- Produces: 画像の名前 `ground-<下の名前>.png`

| 名前 | 決まり |
|---|---|
| `floor_{0,1,2}_{0,1}` | 敷石の面。1 つ目の数は明るさ（0 = 中、1 = 明、2 = 暗）、2 つ目は粒の位置。上の行が明るい線、下の行が目地。縦の目地は描かない。中の色は今の `floor_base` |
| `floor_joint_0`・`floor_joint_8` | 縦の目地だけの透明な絵。目地が左端（0）か真ん中（8）にある |
| `deco_floor_0..3` | 飾り（透明）。ひび 2 通り・欠けた角・小さな傷 |
| `floor_edge_{h,v,outer,inner}` | 床が石でない地面（水・土・草）に接するふちの縁石（透明）。欠けた石の形。`fringe_grass_*` と同じ切り出し方 |
| `bridge_side` | 床のすぐ南の水に重ねる絵（透明）。上 7px が石の側面、その下 5px が水に落ちる影 |
| `carpet_{w,e,m}` | じゅうたんの左の端・右の端・中。端は外側 2px を透明にして床を見せる。端に金の線。右の端だけ外側に床の暗い影 |
| `carpet_end_{w,e,m}` | 南の端の金の線と房。上の 3 枚の代わりに使う |
| `carpet_small_{nw,ne,sw,se}`・`carpet_big_{nw,ne,sw,se}` | ひし形の飾りの 4 分の 1（透明）。4 枚でひし形 1 つ。small は半幅 5px（1 マス幅用）、big は半幅 10px（2 マス幅用） |
| `magic_circle_{nw,ne,sw,se}`（既存）から作る `magic_ring_{nw,ne,sw,se}` | 今の絵の床の画素だけを `.` にした絵。線の画素は 1 つも変えない |
| `wall_top_{0,1,2}` | 壁の上の面。笠石の明るさ 3 通り。目地は描かない |
| `wall_top_joint_v`・`wall_top_joint_h` | 笠石の目地（透明）。v は左端の縦線、h は上端の横線 |
| `wall_top_edge_{h,v,outer,inner}` | 上の面が、上の面でない所に接する明るい縁（透明） |
| `wall_low_{0,1,2}` | 高さ 16px の正面。上に笠石の影、下に幅木 |
| `wall_high_{0,1,2}`・`wall_mid_{0,1,2}`・`wall_base_{0,1,2}` | 正面の上の段（笠石の影つき）・中の段・下の段（幅木つき）。32px は high + base、48px は high + mid + base |
| `wall_end_w`・`wall_end_e` | 正面の左右の端の縦の縁（透明）。w は明るく、e は暗い |
| `wall_pier_{high,mid,base}` | 付け柱。48px の正面に縦に 3 枚で 1 本 |

- 正面のれんがは 8px の段で、どの組み合わせで並べても段がつながる。横の目地は端をまたがせない
- 見本の色のうち今の色見本に無い石と床の中間の色（`art.py` の `G`・`F`）は、forge の手順で測ってから、`stone_*`・`floor_*` の続きの名前で足す。既存の値は変えない

- [ ] **Step 1: 作業のブランチを確かめる。** `git branch --show-current` が `feat/terrain-indoor`（この計画のコミットがあるブランチ）であること
- [ ] **Step 2: 絵を描く。** `magic_ring_*` は、使い捨てスクリプトで元の絵との差が「床の色 → 透明」だけなのを確かめる
- [ ] **Step 3: 検査を通す**（`pixel-asset-forge/` で）

Run: `.venv/bin/python tools/validate.py && .venv/bin/python tools/check_colors.py assets/tile`
Expected: 終了コード 0

- [ ] **Step 4: `layouts/indoor.txt` に全点を並べ、`tilemap.py --layout layouts/indoor.txt` の絵を見る。** 床に縞が出ないこと、れんがの段がつながること、見本の床・壁と同じ明るさであること。違えば描き直す
- [ ] **Step 5: `sprites.json` に足し、README「ドット絵の作りかた」の 3 段の手順で書き出す。** `git status` で、既存の PNG に差分が出ないことを見る
- [ ] **Step 6: `ground-tiles.json` に、歩ける所に敷く絵を足す**（`floor_*` の全部・`deco_floor_*`・`carpet_*` の全部・`magic_ring_*`）。`.venv/bin/python tools/ground_check.py ../ground-tiles.json` が 0 で終わること
- [ ] **Step 7: `types/tile/SPEC.md` に、名前と重ね方を「屋内の床と壁」の節として書く。** `UPSTREAM.md` に 1 行足す
- [ ] **Step 8: コミット** `feat: 屋内の床・壁・じゅうたん・石橋の絵を足す`

---

### Task 2: forge に柱・燭台・祭壇・玉座・門・見張り台・旗を足す

**Files:**
- Create: `pixel-asset-forge/assets/stand/{pillar,candelabra,altar_high,altar_low,throne,gate,tower,banner}.txt`
- Modify: `pixel-asset-forge/palette/uses/stand.json`、`pixel-asset-forge/types/stand/SPEC.md`、`pixel-asset-forge/README.md`（`stand` の点数）、`pixel-asset-forge/UPSTREAM.md`、`sprites.json`
- Create（書き出し）: `assets/images/stand-*.png`

**Interfaces:**
- Produces: `stand-pillar.png` など 8 枚。寸法は下の上限以内

| 名前 | 幅×高さの上限 | 決まり |
|---|---|---|
| `pillar` | 36×52 | 見本の柱を低くした形。笠・縦の溝・台座 |
| `candelabra` | 32×50 | 見本のとおり、ろうそく 3 本。炎の中心は絵の上から 7〜8 行目 |
| `altar_high` | 136×122 | 見本のとおり、3 段の台・水晶・左右の石柱 |
| `altar_low` | 136×84 | `altar_high` の台だけ。水晶と石柱は無し。台の上に紫の印 |
| `throne` | 96×36 | 赤い座と高い背もたれ、左右に広がる金の飾り。マップの上端で切れないよう、高さはこれを超えない |
| `gate` | 136×84 | 4 マスで 1 つの門。左右の石の柱、上の石のまぐさ、鉄の帯を打った両開きの板戸 |
| `tower` | 40×84 | 見張り台。上に胸壁と床、正面に狭間。まわりの壁より 16px 高い |
| `banner` | 20×42 | 見本の旗（紫と金）。下の 4 行は透明にする |

影は、床・草・土のどれの上にも立つので、`floor_dark` の丸い形を足もとの下 4 行に収める。

- [ ] **Step 1: 絵を描く。** `render.py` の `_x8.png` で 1 枚ずつ見る。見本と同じ物（柱・燭台・高い祭壇・旗）は見本の拡大と並べる
- [ ] **Step 2: `validate.py`・`check_colors.py assets/stand` が 0 で終わること。** forge のテスト `.venv/bin/python -m unittest discover -s tests` も通す
- [ ] **Step 3: `sprites.json` に足して書き出す**（Task 1 の Step 5 と同じ手順）
- [ ] **Step 4: コミット** `feat: 柱・燭台・祭壇・玉座・門・見張り台の絵を足す`

---

### Task 3: 床と壁を選んで描く

**Files:**
- Create: `src/render/terrain/wall-art.ts`・`floor-art.ts`、Test: `wall-art.test.ts`・`floor-art.test.ts`
- Modify: `src/render/terrain/field.ts`（`Ground` に `'floor'`）、`ground-art.ts`、`stand-art.ts`（`hasNewArt`）、`stand-art.test.ts`（`hasNewArt` の一覧）、`src/engine/schema/terrain.ts`（`NEW_ART`）、`src/render/battle/terrain.ts`

**Interfaces:**
- Consumes: Task 1 の画像の名前、`terrainAt`・`edgeShape`・`hash`
- Produces:

```ts
// ground-art.ts の Layer に 1 つ足す
export type Layer = { art: string; quarter?: Quarter; half?: 'w' | 'e'; deco?: true; dx?: number; dy?: number }; // half は小マスの左右の半分（8×16）だけ
// wall-art.ts
export type WallPart = 'top' | 'face';
export function wallPart(stage: StageDef, sx: number, sy: number): WallPart | null; // 壁のなかまでない小マスは null
export function wallLayers(stage: StageDef, sx: number, sy: number): Layer[];
export function wallShade(stage: StageDef, sx: number, sy: number): { n: boolean; w: boolean }; // 壁ぎわの影。壁の小マスは両方 false
export function backWalls(stage: StageDef): { from: number; to: number }[]; // 高さ 48px の正面。小マスの x の範囲（両端を含む）。Task 4 の旗も使う
// floor-art.ts
export function floorLayers(stage: StageDef, sx: number, sy: number): Layer[];
```

`groundLayers` は、壁の小マスなら `wallLayers`、床の小マスなら `floorLayers` を返す。

**壁の規則**

- 壁のなかま: `wall-top`・`wall-face`・`gate-door`・`gate-door-l`・`gate-door-r`・`tower-top`・`tower-front`・`throne-hall`。`groundAt` は `null` のままにし、草や岸のふちを壁の側に作らない
- 上の面のマス: `wall-top`・`tower-top`・`throne-hall`。加えて、すぐ南のマスが `wall-top` の `wall-face`（11 の左端のように、外の壁が続いている所）
- 上の面のマスでも、次のときは下の小マスだけ `face`: 南のマスが地図の中にあって壁のなかまでない／いちばん北の行で、南のマスが正面のマス（18・20 の奥の壁）
- 正面のマスは上下とも `face`
- `face` が縦に続く数で絵を選ぶ: 1 → `wall_low`、2 → `wall_high`・`wall_base`、3 → `wall_high`・`wall_mid`・`wall_base`。左右のとなりの小マスが `face` でも `top` でもなければ `wall_end_w`／`wall_end_e` を重ねる
- 付け柱（3 段の正面だけ）: 正面の左端 a と右端 b（小マス）に対して a・a+5・a+9・b−9・b−5・b の列は `wall_pier_*`
- 上の面: 1 マスごとに明るさを選ぶ。西と北のマスも上の面なら、境に `wall_top_joint_v`／`_h`。3 マスに 1 つほどは西（縦の壁では北）と同じ明るさにして目地を省き、2 マスぶんの長い石にする。上の面でない小マスに接する角に `wall_top_edge_*`。地図の外との間に縁は作らない

**床の規則**

- `floor-stone`・`pillar`・`candelabra`・`carpet`・`magic-circle`・`altar-top`・`altar-front` の地面は `'floor'`
- 小マスの行ごとに、敷石を左から並べる。幅は 24・24・32・32・40px から、始まりのずれは 0・8・16px から、行と順番の `hash` で選ぶ。明るさは石ごとに 中 6：明 2：暗 2。石の境が小マスの真ん中に来たら、左右を `half` で別の明るさにし、`floor_joint_8` を重ねる
- `floor-stone` だけ、20 小マスに 1 つほど `deco_floor_*` を置く
- `carpet`: 西のとなりがじゅうたんでない小マスは `w`、東がじゅうたんでなければ `e`、ほかは `m`。すぐ南の小マスがじゅうたんでなければ `carpet_end_*`。ひし形は、横はじゅうたんの真ん中の線、縦は 1 マスに 1 つ（マスの真ん中）で、幅 1 マスなら `small`、2 マスなら `big`
- `magic-circle`: 床の上に `magic_ring_*` の 4 枚
- 床が `water`・`dirt`・`plain` に接する角に `floor_edge_*`。床に接する水には岸（`shore_mud_fresh_*`）を作らず、すぐ北が床の水の小マスに `bridge_side` を重ねる

**壁ぎわの影**

- `n`: すぐ北の小マスが `face`。`w`: すぐ西の小マスが壁のなかま
- 描きための最後（飾りの後）に、`rgba(20, 14, 30, α)` で重ねる。`n` は上から 8px が α 0.38・次の 6px が 0.20、`w` は左から 8px が 0.28・次の 5px が 0.13。今の絵のままのマス（村など）にもかける。物とユニットにはかからない

- [ ] **Step 1: 失敗するテストを書く**（ステージは `realStages()` から id で取る。小マスの番号で書く）

```ts
// wall-art.test.ts
it('上の面と 正面を まわりの マスから 分ける', () => {
  expect(wallPart(stage2, 6, 1)).toBe('face');   // 北の壁の下半分
  expect(wallPart(stage2, 0, 1)).toBe('top');    // 左の壁が続く角
  expect(wallPart(stage2, 6, 45)).toBeNull();    // 木は 壁でない
  expect(wallPart(stage11, 0, 15)).toBe('top');  // 下に 壁が 続く wall-face
  expect(wallPart(stage11, 2, 15)).toBe('face');
  expect(wallPart(stage20, 4, 1)).toBe('face');  // 奥の壁は 1 マス半
  expect(wallPart(stage20, 4, 44)).toBe('top');  // 南の壁
});
it('正面の 高さは 16・32・48px だけ', () => { /* 20 ステージの全列で、face が縦に続く数が 1〜3 */ });
it('奥の壁に 付け柱が 左右 同じ形で 並ぶ', () => {
  const piers = (s: StageDef) => range(0, 32).filter((sx) => wallLayers(s, sx, 2).some((l) => l.art === 'ground-wall_pier_mid'));
  expect(piers(stage18)).toEqual([2, 7, 11, 20, 24, 29]);
  expect(piers(stage20)).toEqual([2, 7, 11, 20, 24, 29]);
});
it('影は 正面の すぐ下と 壁の すぐ東', () => {
  expect(wallShade(stage20, 2, 4)).toEqual({ n: true, w: true });
  expect(wallShade(stage20, 10, 10)).toEqual({ n: false, w: false });
  expect(wallShade(stage20, 0, 4)).toEqual({ n: false, w: false }); // 壁には かけない
});
// floor-art.test.ts
it('じゅうたんは 幅 1 マスなら 小さい ひし形、2 マスなら 大きい ひし形', () => { /* stage10 の全 carpet は small だけ、stage20 は big だけ */ });
it('じゅうたんの 南の端に 房が 付く', () => { /* stage10・stage20 で、南が carpet でない carpet の小マスは carpet_end_ を含み、ほかは含まない */ });
it('石橋の 下の水に 側面が 付き、岸は 付かない', () => {
  expect(arts(groundLayers(stage15, 2, 10))).toContain('ground-bridge_side'); // マス (1,5) は水、(1,4) は床
  /* stage15 の全部の水で shore_ を含まない */
});
it('床の石の 目地は 24px 以上 離れる', () => { /* stage20 の 1 行で floor_joint_0／_8 の位置を集め、差が 24〜40 */ });
it('legend の 無い ステージは 空', () => { expect(groundLayers(stageOf(['.#'], null), 0, 0)).toEqual([]); });
```

コメントで書いた所も、書いたとおりの検査を実装する。「選んだ絵は全部 `assets/images` にある」「起動時に確かめる絵の一覧に入っている」の既存の 2 つのテストが、床と壁も見る。

- [ ] **Step 2: 落ちることを見る** `npx vitest run src/render/terrain`
- [ ] **Step 3: 実装する。** `hasNewArt` は、`groundOf` が `null` でないか、壁のなかまなら true。`paintGround` に `half` の切り出しと、最後の影の重ね描きを足す
- [ ] **Step 4: 通ることを見る** `npx vitest run src/render/terrain src/engine src/layers.test.ts` と `npx tsc --noEmit`
- [ ] **Step 5: 10 ステージを撮って見る。** 柱・燭台・祭壇・門・見張り台はまだ出ないのが正しい。20 の床・壁・じゅうたん・影を見本と並べて見る。2・6・10・11 は壁の角、15 は橋のふちを拡大して見る
- [ ] **Step 6: コミット** `feat: 屋内の床と壁を、まわりのマスから選んで描く`

---

### Task 4: 屋内と砦の立つ物、明かりの中心

**Files:**
- Modify: `src/render/terrain/stand-art.ts`・`stand-art.test.ts`、`src/render/lighting.ts`・`lighting.test.ts`、`src/engine/schema/terrain.ts`（`NEW_ART`）

**Interfaces:**
- Consumes: Task 2 の画像の名前、`backWalls`・`canStand`
- Produces: `standsOf` の形は変えない。`lightSources` の形も変えない

規則（`x` は絵の真ん中、`bottom` は根元のマスの下の端 + 4、`foot` はマスの下の端 − 2）:

| 物 | 置き方 |
|---|---|
| `pillar`・`candelabra` | 1 マスに 1 つ、マスの真ん中 |
| 祭壇 | `altar-top` 4×1 と `altar-front` 4×1 のかたまりに 1 つ。すぐ北の 4 マスのどれにも人が立てなければ `altar_high`、立てるなら `altar_low` |
| 門 | `gate-door-l`・`gate-door`・`gate-door`・`gate-door-r` の並びに 1 つ |
| 見張り台 | `tower-front` のマスに 1 つ |
| 玉座 | `throne-hall` のマスに 1 つ |
| 旗 | `backWalls` ごとに 2 つ。左は付け柱 a+5 と a+9 のちょうど間、右は左右対称の位置。`bottom` は正面の下の端 |

明かり: 燭台の輪の中心は、マスの真ん中から 23px 上（炎の高さ）。たき火とランプは工程 3 まで今のまま。

- [ ] **Step 1: 失敗するテストを書く**

```ts
// stand-art.test.ts
const count = (id: string, art: string) => standsOf(byId(id)).filter((s) => s.art === `stand-${art}`).length;
it('門・見張り台・祭壇・玉座は、組ごとに 1 つ', () => {
  expect(count('stage9', 'gate')).toBe(1);
  expect(count('stage17', 'gate')).toBe(1);
  expect(count('stage2', 'tower')).toBe(4);
  expect(count('stage10', 'throne')).toBe(1);
});
it('水晶の 祭壇は 後ろが 壁の ステージ 20 だけ', () => {
  expect([count('stage20', 'altar_high'), count('stage20', 'altar_low')]).toEqual([1, 0]);
  expect([count('stage6', 'altar_high'), count('stage6', 'altar_low')]).toEqual([0, 1]);
});
it('奥の壁の 旗は 左右対称', () => {
  for (const id of ['stage18', 'stage20']) {
    expect(standsOf(byId(id)).filter((s) => s.art === 'stand-banner').map((s) => s.x).sort((a, b) => a - b)).toEqual([152, 360]);
  }
});
it('柱と 燭台の マスには 必ず 1 つ 立つ', () => { /* 20 ステージの pillar・candelabra の全マス */ });
// lighting.test.ts
it('燭台の 明かりは 炎の 高さ', () => {
  const s = stage(['C'], { C: { terrain: 'candelabra', walkable: false, light: 40 } }, 0.7);
  expect(lightSources(s)).toEqual([{ x: 16, y: -7, radius: 40 }]);
});
```

「北に 人が 立てる マスの 物は、上へ 16px までしか はみ出さない」の既存のテストは、絵が根元のマスを 2 マスぶん使う物（祭壇・門・見張り台）では、いちばん上のマスを基準に見るように直す。

- [ ] **Step 2: 落ちることを見る** `npx vitest run src/render/terrain src/render/lighting.test.ts`
- [ ] **Step 3: 実装し、通ることを見る**
- [ ] **Step 4: 人を置いて撮る。** 柱・燭台・見張り台・門・低い祭壇のそれぞれ真後ろと手前、壁のすぐ下。頭と HP バーが見えること
- [ ] **Step 5: コミット** `feat: 柱・燭台・祭壇・玉座・門・見張り台を立つ物として描く`

---

### Task 5: 画面と速さを確かめ、文書を直す

**Files:**
- Modify: `README.md`（「地面と立つ物の描き方」「アセットの大きさの規約」の寸法）、`HANDOVER.md`（`## 進捗`）、`pixel-asset-forge/types/tile/SPEC.md`（「城内セットの決めごと」のうち、ゲームで使わなくなった並べ方）

- [ ] **Step 1: 20 ステージの戦闘の画面を撮り、1 枚ずつ見る。** 20 は見本と並べる。欠けた絵、つながらない目地、壁の角、草・土・水と床の境目を探し、見つけたら直す。屋外のステージに変化が無いことも見る
- [ ] **Step 2: 予告の丸。** 20 で、柱をまたぐ位置に大魔法の丸を出して撮る（`out/terrain-review/harness.ts` の `goal` と同じやり方で、`state.spell` を入れる口を写しの道具に足す。`src` は変えない）。丸のふちが柱の左右でつながって見えればよい。見えなければ、描く順を変えず、結果を台帳に書いて依頼者に見せるページに載せる
- [ ] **Step 3: 暗い 6・19。** 明かりの内と外を拡大して見る。炎が輪の中心にあること
- [ ] **Step 4: 速さ。** ステージ 20 の戦闘で `drawBattle` 300 回の平均時間を、`develop` と同じ条件で測る（`bench`）。Expected: `develop` 以下
- [ ] **Step 5: `node out/terrain-step1/check-maps.mjs`。** Expected: 20 ステージ、差 0
- [ ] **Step 6: 文書を直し、`npm run test:full`・`npm run build`・forge の `validate.py`・`check_colors.py assets/tile assets/stand`・`ground_check.py`・unittest を通す**
- [ ] **Step 7: コミット** `docs: 屋内と砦の描き方を書く`。台帳を `docs/superpowers/ledgers/2026-12-25-terrain-look-step2.md` に写す
- [ ] **Step 8: 依頼者に見せる。** ステージ 2・6・9・10・15・20 を、作業の前と左右に並べたページを Artifact で作る（画像は data URI）。新しく形を決めた物（低い祭壇・玉座・門・見張り台）は拡大した絵も載せる。OK をもらうまで push・PR をしない
