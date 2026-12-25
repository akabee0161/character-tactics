# 地形の見た目 工程 3（建物・野営地・石切り場） Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 家・村・柵・外柵・テント・たき火・ランプ・石材・崖を描き直し、全 20 ステージから古いタイルの絵を無くす。

**Architecture:** 工程 1・2 の仕組みに乗せる。建物と野営地の物は `standsOf` が返すはみ出す物、崖は新しい `cliff-art.ts` が「上の面」と「切り立った面」に分けて小マスの絵を返す。物の影は絵に描かず、壁ぎわの影と同じ半透明で地面に描きためる（草・土・砂利のどこに立っても合うように）。最後に古い画像と対応表を消す。

**Tech Stack:** TypeScript・Canvas2D・Vitest、`pixel-asset-forge`（Python 3.14）

**Spec:** `docs/superpowers/specs/2026-12-25-terrain-look-design.md`

主なステージは 5（崖・石材）・7（外柵・縦の柵・家）・8 と 16（テント・たき火・ランプ）・13（家・横の柵）。村は 1・3・4・5・7・9・11・12・13・14・17 にある。

## Global Constraints

- `mapRows`・`legend`（`walkable`・`speed`・`light`）・敵の位置・数値は変えない。明かりは輪の半径を変えず、中心だけを動かす
- 絵の正は forge の文字グリッド。PNG を直接描かない。`tile` 型は 16×16、`stand` 型は背景が透明で幅は偶数、絵の下から 5 行目＝根元のマスの下の端。光は左上
- どの絵になるかは地図とマスの番号だけで決める（`Math.random` を使わない）
- すぐ北に人が立てるマスの物は、マスの上へのはみ出しを 16px までにする。家だけは 34px まで
- 描く順は変えない: 地面 → 明るいステージの地面の印 → 物と体 → 暗い膜 → ユニットの印
- 描画コード（Canvas2D）にはユニットテストを書かない。選ぶ規則の純粋な関数に書く
- push・PR は依頼者の指示があったときだけ。コミットは Conventional Commits + 日本語。モデル名を書かない。コミットの前に `/verify`（文書・テストだけのコミットは除く）
- forge の検査で落ちたら、判定を変えず絵を直す
- Safety Net が python の heredoc や変数で渡すスクリプトを止めるので、スクリプトはファイルに書いて絶対パスで流す

## 参考にする物

- **家・村・横の柵の合格の基準は `out/terrain-mock/shots/stage13-new-battle.png`**（git 管理外）。作り方は `out/terrain-mock/art.py` の `house`・`cottage`・`fence`。形・寸法・色の並びの手本にし、forge の部品として描き直す
- 外柵の並べ方の手本は `out/terrain-review/palmock.png` の**左**。右の案は縄に見えるので採らない
- 崖の「上の面と正面」は、工程 2 の `src/render/terrain/wall-art.ts` と同じ考え方
- 撮影の道具 `out/terrain-review/`（`shoot.ts`・`harness.ts`）。`CHROME=/home/ubuntu/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome CDP_PORT=9395 npx vite-node out/terrain-review/shoot.ts -- <台本.json> <出力フォルダ>`。台本は `[{"name":"13","stage":"stage13","fight":5,"place":[{"x":..,"y":..}],"bench":200}]`。全ステージの台本は `all0.json`・`all1.json`（ポートを変えて並べて流せる）。作業の前の全ステージの画像は `out/terrain-review/after/`

## Review Focus

- **訪れた村が、まだの村と見分けられる**: 今はマスごと暗くなる。替えた絵でも、スマホの大きさでひと目で分かる → Task 3 のテスト、Task 5 の並べた絵
- **家・テントのすぐ後ろに人が立つ**: 体は隠れてよいが、HP バーは見える → Task 5 の撮影
- **暗い 8・16**: 炎が明かりの輪の中心にあり、明かりの外のテントも「通れない物」と分かる → Task 3 のテスト、Task 5 の撮影
- **テントが横に 2 張り並ぶ所（16 の真ん中 `EEEE`）**: 1 張りに融合せず、2 張りに見える → Task 3 のテスト
- **外柵の出っ張り（7 の左右、2×2 マス）と、崖の帯が外の崖につながる所（5）**: 継ぎ目や穴が出ない → Task 2・3 のテスト、Task 5 の撮影

---

### Task 1: forge に建物と野営地の立つ物を足す

**Files:**
- Create: `pixel-asset-forge/assets/stand/` の下の表の 16 点
- Modify: `pixel-asset-forge/palette/uses/stand.json`（要れば `swatches.json`）、`pixel-asset-forge/types/stand/SPEC.md`、`pixel-asset-forge/README.md`（`stand` の点数）、`pixel-asset-forge/UPSTREAM.md`、`sprites.json`
- Create（書き出し）: `assets/images/stand-*.png`

**Interfaces:**
- Produces: `stand-<下の名前>.png`。寸法は上限以内

| 名前 | 幅×高さの上限 | 決まり |
|---|---|---|
| `village` | 44×52 | 見本の小さな家。青い屋根、白い壁、明かりのついた窓 |
| `village_visited` | `village` と同じ | 同じ形で、窓は暗い青。屋根と壁も 1 段暗い色にする（窓だけだと小さくて気付けない） |
| `house_w`・`house_e` | 140×102 | 見本の大きな家。赤い屋根、丸太の壁、煙突、花の箱の付いた窓 2 つ。戸が西寄り（`w`）と東寄り（`e`）。左右反転で作らず、光が左上のまま描く |
| `fence_h` | 32×40 | 見本の横の柵。左右の端で横木がつながる |
| `fence_v` | 16×52 | 縦に続く柵。幅 8〜10px の杭を奥行き 16px ごとに 1 本、間に横木を縦の帯で見せる。32px ずらして重ねたとき、杭の間隔が変わらない |
| `palisade_0`・`palisade_1` | 32×52（同じ高さ） | 先のとがった丸太 4 本（1 本 8px）と、横に渡した木 2 本。2 枚は丸太の高さの並びと木目が違う。左右のどちらの組み合わせでもつながる |
| `tent_0`・`tent_1` | 64×84 | 生成りの布の大きなテント 1 張り。支柱と張り綱。0 は入口が開いて中が暗い、1 は布が閉じている。綱も 64px に収める |
| `campfire` | 34×40 | 石の輪・薪・炎。**炎の真ん中は絵の下から 24 行目** |
| `lamp` | 20×52 | 柱に下げたランプ。**灯の真ん中は絵の下から 42 行目** |
| `stone_0`・`stone_1`・`stone_2` | 36×52 | 切り出した四角い石材の山。0 は大きな山、1 は中くらい、2 は低い山と転がった 1 つ。自然の岩（`boulder_*`）と見分けられるよう、角と平らな面を出す |

- **影は描かない**（ゲームが地面に描く。Task 3）。下の 4 行には、戸口の石段のように前へ出る物だけを描く。無ければ透明にする
- 色は今の色見本を使う。足りなければ forge の手順（`probe_colors.py`）で測ってから足し、既存の値は変えない

- [ ] **Step 1: ブランチを確かめる。** `git branch --show-current` が `feat/terrain-buildings`
- [ ] **Step 2: 絵を描き、`render.py` の `_x8.png` で 1 枚ずつ見る。** 見本のある物（家・村・横の柵）は見本の拡大と並べる
- [ ] **Step 3: 検査**（`pixel-asset-forge/` で） `.venv/bin/python tools/validate.py`、`.venv/bin/python tools/check_colors.py assets/stand`、`.venv/bin/python -m unittest discover -s tests`。Expected: どれも終了コード 0
- [ ] **Step 4: `sprites.json` に足し、README「ドット絵の作りかた」の 3 段の手順で書き出す。** `git status` で既存の PNG に差分が無いこと
- [ ] **Step 5: `types/stand/SPEC.md` に「建物と野営地の立つ物（地形の見た目の工程 3）」の節を足す**（名前・根元のマス数・炎の行・影を描かないこと）。`UPSTREAM.md` に 1 行足す
- [ ] **Step 6: コミット** `feat: 家・村・柵・テント・たき火・石材の絵を足す`

---

### Task 2: 崖を上の面と切り立った面に分けて描く

**Files:**
- Create: `pixel-asset-forge/assets/tile/cliff_*.txt`、`src/render/terrain/cliff-art.ts`、Test: `src/render/terrain/cliff-art.test.ts`
- Modify: `src/render/terrain/ground-art.ts`・`wall-art.ts`（`wallShade`）・`stand-art.ts`（`hasNewArt`）、`src/engine/schema/terrain.ts`（`NEW_ART`）、`sprites.json`、`pixel-asset-forge/palette/uses/tile.json`、`pixel-asset-forge/types/tile/SPEC.md`、`pixel-asset-forge/UPSTREAM.md`、`pixel-asset-forge/layouts/quarry.txt`

**Interfaces:**
- Produces:

```ts
// cliff-art.ts
export function cliffPart(stage: StageDef, sx: number, sy: number): WallPart | null; // 崖でない小マスは null
export function cliffLayers(stage: StageDef, sx: number, sy: number): Layer[];
```

| 絵（`ground-<名前>.png`、16×16） | 決まり |
|---|---|
| `cliff_top_{0..3}` | 崖の上の岩の面。4 通りをどう並べても格子に見えない |
| `cliff_top_{h,v,outer,inner}` | 上の面のふち。外側は透明で、ふちは不ぞろいに欠け、明るい線が付く。切り出し方は `grass_lt_{h,v,outer,inner}` と同じ |
| `cliff_high_{0..2}`・`cliff_base_{0..2}` | 高さ 32px の面の上の段と下の段。縦の割れ目が上下でつながる。上の段の上端は張り出した明るいふち、下の段の下端は小石と暗い線 |
| `cliff_low_{0..2}` | 高さ 16px の面 |
| `cliff_end_w`・`cliff_end_e` | 面の左右の端の縁（透明） |

**規則**

- `cliff` のマスは、南のマスが地図の中にあって `cliff` でないとき面になる。すぐ北のマス（地図の中）も `cliff` なら上下とも `face`（32px）、そうでなければ下の小マスだけ `face`（16px）。ほかは `top`
- `top` は、下に砂利（`gravel`）を敷いて `patchLayers` で重ねる。「外」は、地図の中の、`cliff` でない小マス。面の側（南）には、ふちを作らない
- `groundAt` は `null` のまま。`wallShade` は、壁と同じように崖の面のすぐ下と、崖のすぐ東にも影を付ける

- [ ] **Step 1: 絵を描き、`layouts/quarry.txt` の崖を新しい部品に替えて `tilemap.py` で見る。** 石畳でなく岩の崖に見え、面と上の面が明るさで分かれること。検査と書き出しは Task 1 と同じ
- [ ] **Step 2: 失敗するテストを書く**

```ts
it('崖を 上の面と 切り立った面に 分ける', () => {
  expect(cliffPart(stage5, 4, 0)).toBe('top');    // いちばん北の行の上半分
  expect(cliffPart(stage5, 4, 1)).toBe('face');   // 下半分だけ 16px
  expect(cliffPart(stage5, 4, 17)).toBe('top');   // 帯の 1 行目（マス (2,8)）
  expect([18, 19].map((sy) => cliffPart(stage5, 4, sy))).toEqual(['face', 'face']); // 2 行目は 32px
  expect(cliffPart(stage5, 0, 19)).toBe('top');   // 左の外の崖は 続いている
  expect(cliffPart(stage5, 4, 45)).toBe('top');   // 南の崖
  expect(cliffPart(stage5, 4, 4)).toBeNull();     // 砂利
});
it('面の 高さは 16px か 32px', () => { /* stage5 の全列で、face が縦に続く数が 1 か 2 */ });
it('面の 上の ふちは 作らない', () => { /* stage5 で、すぐ南が face の top の小マスは、cliff_top_h・outer・inner を南の角（sw・se）に含まない */ });
it('崖の すぐ下と すぐ東に 影が 付く', () => {
  expect(wallShade(stage5, 2, 2)).toEqual({ n: true, w: true, corner: false });
  expect(wallShade(stage5, 0, 4)).toEqual({ n: false, w: false, corner: false }); // 崖には かけない
});
```

- [ ] **Step 3: 落ちることを見て、実装し、通す** `npx vitest run src/render/terrain src/engine` と `npx tsc --noEmit`
- [ ] **Step 4: ステージ 5 を撮って見る。** 帯が外の崖につながる角、北の行、南の行を拡大する
- [ ] **Step 5: コミット** `feat: 石切り場の崖に高さを付ける`

---

### Task 3: 建物と野営地を立つ物として描く

**Files:**
- Modify: `src/render/terrain/field.ts`（`GROUND`）・`stand-art.ts`、`src/render/battle/draw-battle.ts`・`terrain.ts`、`src/render/lighting.ts`、`src/engine/schema/terrain.ts`（`NEW_ART`）
- Test: `src/render/terrain/stand-art.test.ts`、`src/render/lighting.test.ts`

**Interfaces:**
- Produces:

```ts
export type Stand = { art: string; x: number; bottom: number; foot: number; village?: string }; // village は村の id（stage.villages の col・row で引く）
export function standImage(stand: Stand, visited: readonly string[]): string; // 訪れた村だけ stand-village_visited、ほかは stand.art
export function groundShades(stage: StageDef): { x: number; y: number; w: number; h: number }[]; // 地面に描く物の影（マップの px）
```

地面: `village`・`house-*`・`fence-post`・`palisade` は草、`village-gravel`・`stone-block` は砂利、`tent`・`campfire`・`lamp` は土。

| 物 | 置き方（`bottom` は根元のマスの下の端 + 4、`foot` は − 2。今の `rooted` と同じ） |
|---|---|
| 村 | 1 マスに 1 つ。`village` と `village-gravel` で同じ絵 |
| 家 | `house-wall`・`house-door`・`house-window` が横に 4 マス続く並びに 1 つ。戸が並びの 2 マス目なら `house_w`、3 マス目なら `house_e` |
| 柵 | 東か西が `fence-post` なら `fence_h`。そうでなく北か南が `fence-post` なら `fence_v`。どちらも無ければ `fence_h` |
| 外柵 | 全部のマスに 1 つ。0 と 1 は `hash` で選ぶ。縦に続く列も同じ正面の絵を重ねる |
| テント | 北西の角から 2×2 マスごとに 1 つ。横に 4 マス続けば 2 つ。0 と 1 は `hash` で選ぶ |
| たき火・ランプ | 1 マスに 1 つ |
| 石材 | 1 マスに 1 つ。となりに石材の無いマスは `stone_0`、ほかは `hash` で 0・1・2 |

影: 物の足もとに置く角を落とした長方形。上の端は根元のマスの下の端 − 4、高さ 8px、真ん中は物より 3px 東。幅は 家 132・テント 60・村 40・石材 32・横の柵 32・ランプ 14・縦の柵 12。外柵は、すぐ南が外柵でないマスだけ 32。たき火は無し。色は `rgba(20, 14, 30, 0.3)` で、`paintWallShade` の次に描きためる。角は上下 3 行を左右 5・2・1px ずつ短くする。となり合う横の柵・外柵は二重に濃くならないよう、横に続くぶんを 1 つの長方形にまとめる

明かりの中心: マスの真ん中より、たき火は 4px 上、ランプは 22px 上（燭台の 23px はそのまま）。

`drawVisitedVillages` は消す。

- [ ] **Step 1: 失敗するテストを書く**

```ts
it('家は 4×2 マスに 1 つで、戸の 側が 地図と 合う', () => {
  expect([count('stage7', 'house_w'), count('stage7', 'house_e')]).toEqual([1, 0]);
  expect([count('stage13', 'house_w'), count('stage13', 'house_e')]).toEqual([2, 2]);
});
it('テントは 2×2 マスに 1 張り', () => {
  const tents = (id: string) => count(id, 'tent_0') + count(id, 'tent_1');
  expect([tents('stage8'), tents('stage16')]).toEqual([7, 8]);
});
it('テントと 家の マスは、どの ステージでも 組に 収まる', () => { /* tent のマス数 = テントの数×4、house-* のマス数 = 家の数×8 */ });
it('柵は 続く 向きで 絵が 変わる', () => {
  expect([count('stage7', 'fence_v'), count('stage7', 'fence_h')]).toEqual([12, 0]);
  expect([count('stage13', 'fence_v'), count('stage13', 'fence_h')]).toEqual([0, 8]);
});
it('外柵・石材・たき火・ランプの マスには 必ず 1 つ 立つ', () => { /* 全ステージの該当のマス */ });
it('村は 1 つずつ id を 持ち、訪れると 絵が 変わる', () => {
  /* 村のある 11 ステージで、village を持つ物の id の並びが stage.villages の id と同じ */
  const v = standsOf(byId('stage13')).find((s) => s.village !== undefined)!;
  expect(standImage(v, [])).toBe('stand-village');
  expect(standImage(v, ['v1'])).toBe('stand-village_visited');
  const tree = standsOf(byId('stage13')).find((s) => s.village === undefined)!;
  expect(standImage(tree, ['v1'])).toBe(tree.art);
});
it('横に 続く 柵の 影は 1 つに まとまる', () => {
  expect(groundShades(byId('stage13')).filter((s) => s.w === 128)).toHaveLength(2);
});
// lighting.test.ts
it('たき火と ランプの 明かりは 炎の 高さ', () => {
  /* campfire・lamp を 1 マスずつ置いた暗いステージで、y が 16 - 4 = 12 と 16 - 22 = -6 */
});
```

既存の「上へ 16px までしか はみ出さない」のテストは、`tent_*` を 2 マスぶんの物に足し、`house_*` は 2 マスぶんで 34px までにする。「使う絵は全部ある」「起動時の一覧に入っている」の 2 つは、`stand-village_visited` も使う絵に足す。

- [ ] **Step 2: 落ちることを見て、実装し、通す** `npx vitest run src/render src/engine` と `npx tsc --noEmit`
- [ ] **Step 3: ステージ 5・7・8・13・16 と、村のあるステージ 1・17 を撮って見る。** 13 は見本と並べる
- [ ] **Step 4: コミット** `feat: 家・村・柵・テント・たき火・石材を立つ物として描く`

---

### Task 4: 古いタイルの絵と対応表を消す

**Files:**
- Delete: `assets/images/tile-*.png`（37 枚）
- Modify: `src/engine/schema/terrain.ts`、`src/engine/registry.ts`・`registry.test.ts`、`src/engine/sheet-size.test.ts`、`src/render/battle/terrain.ts`、`src/render/sprites.ts`・`sprites.test.ts`、`src/render/terrain/stand-art.ts`・`stand-art.test.ts`、`sprites.json`、`ground-tiles.json`、`CLAUDE.md`、`tools/anim-page.py`

**Interfaces:**
- Produces: `terrainImages(t: Terrain): readonly string[]`（`newArtImages` の改名。表は `Partial` をやめて `Record<Terrain, readonly string[]>` にし、地形を足して絵を書き忘れると型で落ちるようにする）

- [ ] **Step 1: テストを直す。** `sheet-size.test.ts` の「タイルの じっすん」は、`assets/images/ground-*.png` が全部 16×16 であることを見る形に替える。`registry.test.ts` の 2 つから `tile-tree.png` を外す。`hasNewArt`・`tileSide` のテストは消す
- [ ] **Step 2: コードから `oldTileImage`・`hasNewArt`・`tileSide`・`TILE_SIDES` と、`paintGround` の「今の絵を敷く」枝を消す。** `terrain` が `null` のマスと `legend` の無いステージの単色は残す
- [ ] **Step 3: `sprites.json` の `tile-*.png` の行と画像を消す。** `ground-tiles.json` からは、もう敷かない絵（`tile/plain`・`dirt`・`gravel`・`gravel_wet`・`ford`・`forest`・`floor_stone`、`sets/carpet`・`sets/magic_circle`）を外す。forge の文字グリッドと `layouts/`・`sets/` は消さない（forge の側の資料で、ほかのレイアウトが使う）
- [ ] **Step 4: ユニットの動きの確認ページの道具 `tools/anim-page.py` が背景に敷く `tile-plain.png` を、`ground-grass_0.png`（同じ 16×16）に替える。** 1 体でページを作り、草の背景が出ることを見る
- [ ] **Step 5: 残りが無いことを見る。** `git grep -nE "oldTileImage|hasNewArt|tileSide|TILE_SIDES|tile-[a-z]+(-[a-z]+)*\.png" -- src tools sprites.json README.md CLAUDE.md` に残るのは、`schema.test.ts` の不正な値の例と、Task 5 で直す README だけ
- [ ] **Step 6: 書き出しをやり直して `git status` に `tile-*.png` が戻らないこと、`npm run test:full`・`npm run build`・`ground_check.py ../ground-tiles.json` が通ること**
- [ ] **Step 7: コミット** `refactor: 古いタイルの絵と対応表を消す`

---

### Task 5: 全 20 ステージを確かめ、文書を直す

**Files:**
- Modify: `README.md`（「アセットの大きさの規約」「地面と立つ物の描き方」「タイル画像」、`legend` の `light` の説明、「村と説得」の「一度訪れると暗くなり」）、`CLAUDE.md`（`ground-tiles.json` の行）、`HANDOVER.md`（`## 進捗`）

- [ ] **Step 1: 全 20 ステージを撮り、1 枚ずつ見る。** 欠けた絵、継ぎ目、穴、単色のマスを探して直す。工程 1・2 のステージは、`out/terrain-review/after/` と `npm run shots:compare` で比べ、違いが村のまわりだけであること（村のまわりは草の濃淡も変わる）
- [ ] **Step 2: 人を置いて撮る。** 家・テント・村・横と縦の柵・外柵・石材・崖の、それぞれ真後ろと手前。家とテントの後ろの人は HP バーが見えること
- [ ] **Step 3: 訪れた村。** 訪れる前と後を並べて撮り、スマホの大きさ（幅 390px）に縮めても違いが分かること。`harness.ts` の写しに `state.visited` を入れる口を足す。`src` は変えない
- [ ] **Step 4: 暗い 8・16。** 明かりの内と外を拡大して見る
- [ ] **Step 5: 速さ。** ステージ 7（外柵 78 枚）・16・5 を、`develop` と同じ条件で `bench` 200 回測る。Expected: `develop` からの増えが 0.5ms 以下。超えたら、北に人が立てない外柵を地面と一緒に描きためる
- [ ] **Step 6: 地図が変わっていないこと。** `git diff develop -- assets/stages` が空
- [ ] **Step 7: 文書を直す。** README から「今の絵のままのマス」「上の地形ではないマス」「タイル画像」の古い説明を消し、崖・建物・野営地・物の影・訪れた村を書く。`npm run test:full`・`npm run build`、forge の `validate.py`・`check_colors.py assets/tile assets/stand`・`ground_check.py`・unittest を通す
- [ ] **Step 8: コミット** `docs: 建物・野営地・石切り場の描き方を書く`。台帳を `docs/superpowers/ledgers/2026-12-25-terrain-look-step3.md` に写す
- [ ] **Step 9: 依頼者に見せる。** ステージ 5・7・8・13・16 の前と後、訪れた村の前と後、見本の無かった物（外柵・テント・たき火・ランプ・石材・崖・縦の柵）の拡大を、Artifact のページで見せる（画像は data URI）。OK をもらうまで push・PR をしない
