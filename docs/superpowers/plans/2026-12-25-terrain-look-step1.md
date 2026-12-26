# 地形の見た目 工程 1（仕組みと屋外） Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 地面のふち・はみ出す木・奥から描く順の仕組みを入れ、草・道・川・木・岩を新しい絵にする。

**Architecture:** `src/render/terrain/` の純粋な関数が、地図から「小マス（16px）ごとに重ねる絵」と「立っている物の一覧」を選ぶ。`src/render/battle/` は、地面をステージごとに 1 枚に描きため、物とユニットの体を足もとの順に描く。新しい絵がまだ無い地形（壁・家・テントなど）は、今の絵を敷いたままにする。

**Tech Stack:** TypeScript・Canvas2D・Vitest、`pixel-asset-forge`（Python 3.14）

**Spec:** `docs/superpowers/specs/2026-12-25-terrain-look-design.md`

この計画は工程 1 だけ。工程 2（砦と屋内）・工程 3（建物・野営地・石切り場）は、工程 1 が `develop` に入ってから、できた仕組みの上で計画を書く。

## Global Constraints

- `mapRows`・`walkable`・`speed`・`light`・敵の位置・数値は変えない
- 魔法陣・ユニット・画面の部品の絵は変えない
- 絵の正は forge の文字グリッド。PNG を直接描かない。`tile` 型は 16×16、`stand` 型は背景が透明で大きさ自由・幅は偶数
- 絵は等倍で描く。小マスは 16px、1 マス（32px）＝ 2×2 小マス
- どの絵になるかはマスの番号だけで決める（`Math.random` を使わない）
- すぐ北に人が立てるマスの物は、マスの上へのはみ出しを 16px までにする（家だけ例外。家は工程 3）
- 印（HP バー・旗・選択の輪）は必ず物より上に描く
- 描画コード（Canvas2D）にはユニットテストを書かない。選ぶ規則と順番の純粋な関数に書く
- `main` に出すのは工程 3 が終わってから。push・PR は依頼者の指示があったときだけ
- コミットは Conventional Commits + 日本語。モデル名を書かない。コミットの前に `/verify`（文書・テストだけのコミットは除く）
- Safety Net が python の heredoc を止めるので、スクリプトはファイルに書いて流す

## 参考にする物

- 見本のコード `out/terrain-mock/newterrain.ts`（ふちの形・木の間引き・濃淡の式。捨てる前提なので写さず、規則だけを使う）と画面 `out/terrain-mock/shots/stage12-new-battle.png`・`stage14-new-battle.png`（git 管理外）。**見え方の合格の基準はこの 2 枚**
- オオモノ釣り `/home/ubuntu/workspace/bfj-field`（読むだけ。`src/render/tile-art.ts`・`field.ts` と forge）。無ければ `/home/ubuntu/workspace/big-fish-journey` の `origin/develop`

## Review Focus

- **飛ぶユニット（ピコ）が木・岩・川の上にいる**: 木に隠れず、いちばん手前に描かれる → Task 5 のテスト
- **戦闘をやり直す・別のステージへ移る**: 前のステージの地面が残らない → Task 4 はステージの定義ごとに描きためる。Task 6 で画面を確かめる
- **画像の読み込みが終わる前に戦闘に入る**: 欠けた地面を描きためて残さない → Task 4（全部読めるまで描きためない）
- **`legend` の無いステージ（テスト用）**: 今と同じ単色で描き、落ちない → Task 3 のテスト
- **暗いステージ（8・16）**: 木は膜の下、HP バーは膜の上 → Task 5・Task 6 の撮影

---

### Task 1: 凡例を画像の名前から地形の名前に替える

**Files:**
- Create: `src/engine/schema/terrain.ts`
- Modify: `src/engine/schema/stage-map.ts`（`LegendEntry`・`DEFAULT_LEGEND`・`readLegend`）、`src/engine/registry.ts:208-212`、`src/render/battle/terrain.ts`、`assets/stages/*.json`（20 個）、`README.md`「マスの文字」「タイル画像」
- Test: `src/engine/schema.test.ts`、`src/engine/registry.test.ts`、`src/engine/sheet-size.test.ts`、ほか `tile:` を書いているテスト

**Interfaces:**
- Produces:
  - `TERRAINS`: 地形の名前の `as const` 配列。今の画像の名前から `tile-` と `.png` を除いたもの（`plain`・`dirt`・`gravel`・`gravel-wet`・`water`・`ford`・`forest`・`tree`・`rock`・`village`・`wall-top` … 20 ステージで使っている全部）
  - `type Terrain = (typeof TERRAINS)[number]`
  - `oldTileImage(t: Terrain): string` … `` `tile-${t}.png` ``
  - `LegendEntry = { terrain: Terrain | null; walkable: boolean; speed?: number; light?: number }`

- [ ] **Step 1: 失敗するテストを書く**（`schema.test.ts`。既存の `tile:` は `terrain:` に直す）

```ts
it('legend の terrain を 読む', () => {
  const r = parseStage({ ...VALID_STAGE, legend: { '.': { terrain: 'plain', walkable: true }, T: { terrain: 'tree', walkable: false } } });
  expect(r.ok && r.value.legend?.T).toEqual({ terrain: 'tree', walkable: false });
});
it('知らない terrain は エラー', () => {
  const r = parseStage({ ...VALID_STAGE, legend: { '.': { terrain: 'tile-plain.png', walkable: true } } });
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.errors[0]?.path).toBe('legend...terrain');
});
```

関数名と `VALID_STAGE` の形は同じファイルの既存のテストに合わせる。

- [ ] **Step 2: `npx vitest run src/engine/schema.test.ts` で落ちることを見る**
- [ ] **Step 3: 実装する。** `registry.ts` の検査は `oldTileImage(entry.terrain)` が画像にあるかを見る（`path` は `legend.<文字>.terrain`）。`sheet-size.test.ts` の一覧も `oldTileImage` で作る
- [ ] **Step 4: ステージの JSON を書き換える。** `"tile":"tile-<名前>.png"` → `"terrain":"<名前>"` の置き換えだけにし、JSON を整形し直さない
- [ ] **Step 5: 地図が変わっていないことを突き合わせる。** 使い捨てスクリプトで、`git show develop:assets/stages/stageN.json` と今のファイルを読み、`legend` 以外が完全に同じこと、`legend` の各文字の `walkable`・`speed`・`light` が同じことを 20 個とも確かめる。Expected: 差 0
- [ ] **Step 6: `npm test` と `npx tsc --noEmit` が通ることを見る。** 今の絵のまま描けることを `npm run shots -- --out out/terrain-step1/task1` と `develop` の撮影との `npm run shots:compare` で確かめる。Expected: 全画面で一致
- [ ] **Step 7: コミット** `refactor: ステージの凡例を画像の名前から地形の名前に替える`

---

### Task 2: forge に stand 型と屋外の絵を足す

**Files:**
- Create: `pixel-asset-forge/types/stand/SPEC.md`、`pixel-asset-forge/palette/uses/stand.json`、`pixel-asset-forge/assets/stand/*.txt`、`pixel-asset-forge/assets/tile/` の下の表の絵、`pixel-asset-forge/layouts/outdoor.txt`
- Modify: `pixel-asset-forge/tools/palette.py:19`（`TYPES` に `"stand"`）、`pixel-asset-forge/palette/swatches.json`・`uses/tile.json`、`pixel-asset-forge/types/tile/SPEC.md`、`pixel-asset-forge/CLAUDE.md:218`、`pixel-asset-forge/UPSTREAM.md`、`sprites.json`、`ground-tiles.json`
- Create（書き出し）: `assets/images/ground-*.png`・`assets/images/stand-*.png`

**Interfaces:**
- Produces: 画像の名前。タイルは `ground-<名前>.png`、立つ物は `stand-<名前>.png`（`_` はそのまま。例 `ground-grass_0.png`・`stand-tree_0.png`）

オオモノ釣りの forge から文字グリッドを写す物（使っている用途の色と色見本だけを一緒に写す）:

| 名前 | 使い道 |
|---|---|
| `grass_0..5`、`grass_lt_0..5`、`grass_lt_{h,v,outer,inner}` | 草と、明るい草 |
| `fringe_grass_{h,v,outer,inner}` | 道・砂利にかぶさる草 |
| `deco_grass_0..5` | 花・草むら・小石・シダ |
| `shore_mud_fresh_{h,v,outer,inner}` | 川岸 |
| `stand` の `tree_0..2`・`bush_0..2` | 木・茂み |

新しく描く物:

| 名前 | 決まり |
|---|---|
| `dirt_0..3`・`gravel_0..3`・`gravel_wet_0..3` | 今の `dirt`・`gravel`・`gravel_wet` と同じ色と細かさ。粒の位置だけを変える。どの組み合わせで並べても継ぎ目が出ない |
| `gravel_wet_{h,v,outer,inner}` | 乾いた砂利の上に重ねる、濡れた砂利のふち。`grass_lt_*` と同じぎざぎざの形 |
| `water_0..1`・`water_{h,v,outer,inner}` | 今の `water` と同じ色。ふちは `ford` の上に重ねる |
| `ford_0..1` | 今の `ford` と同じ色 |
| `undergrowth_0..3`・`undergrowth_{h,v,outer,inner}` | 遅くなる森の地面。`#2b6136` くらいの暗い緑。草の上に重ねる |
| `stand` の `boulder_0..2` | 大きな岩。幅 34〜38・高さ 34〜42。形は `rock_grass_*` を手本に、面を分けて描き直す（拡大で済ませない）。足もとに草の暗い影 |

オオモノ釣りと名前が同じで色の違う色見本（`sand_*`・`moss_*`）は、上の絵では使わない。ほかで食い違いが出たら、既存の値を変えず、別の名前で足す。

- [ ] **Step 1: 型・色・文字グリッドを写し、新しい絵を描く。** `types/stand/SPEC.md` の「置く位置」は、このゲームに合わせて次に直す: 横は絵の真ん中＝根元の真ん中、縦は絵の下から 5 行目＝根元のマスの下の端、根元は 32px のマスで数える
- [ ] **Step 2: 検査を通す**（`pixel-asset-forge/` で）

Run: `.venv/bin/python tools/validate.py && .venv/bin/python tools/check_colors.py assets/tile assets/stand`
Expected: 終了コード 0。
続けて `.venv/bin/python tools/tilemap.py --unplaced` を流す。前から置かれていないタイルが 10 点あるので終了コードは 1 でよい。新しい絵が一覧に出ないこと

- [ ] **Step 3: `layouts/outdoor.txt` を組んで見る。** `tilemap.py --layout layouts/outdoor.txt` で、`dirt_*`・`gravel_*` を不規則に並べたときに継ぎ目や縞が見えないかを見る。見えたら描き直す
- [ ] **Step 4: `sprites.json` に足し、README「ドット絵の作りかた」の 3 段の手順で書き出す。** 既存の PNG に差分が出ないことを `git status` で見る
- [ ] **Step 5: `ground-tiles.json` に歩ける新しい地面を足す**（`grass_*`・`grass_lt_0..5`・`dirt_*`・`gravel_*`・`gravel_wet_0..3`・`ford_*`・`undergrowth_0..3`）。`.venv/bin/python tools/ground_check.py ../ground-tiles.json` が 0 で終わること
- [ ] **Step 6: forge のテスト** `.venv/bin/python -m unittest discover -s tests` が通ること。`UPSTREAM.md` に、写した元のコミットと、足した型・絵を 1 行で書く
- [ ] **Step 7: コミット** `feat: 屋外の地面・木・岩の絵と stand 型を足す`

---

### Task 3: 地面と立つ物を選ぶ規則

**Files:**
- Create: `src/render/terrain/field.ts`・`ground-art.ts`・`stand-art.ts`
- Test: `src/render/terrain/field.test.ts`・`ground-art.test.ts`・`stand-art.test.ts`

**Interfaces:**
- Consumes: `Terrain`・`LegendEntry`（Task 1）
- Produces:

```ts
// field.ts
export const SUB = 16; // 小マスの大きさ（px）
export type Ground = 'grass' | 'dirt' | 'gravel' | 'gravel-wet' | 'water' | 'ford' | 'undergrowth';
export type EdgeShape = 'open' | 'h' | 'v' | 'outer' | 'inner';
export type Quarter = 'nw' | 'ne' | 'sw' | 'se';
export function hash(...values: number[]): number;                       // 0 以上の整数
export function terrainAt(stage: StageDef, cx: number, cy: number): Terrain | null; // 地図の外は端のマスと同じ
export function canStand(stage: StageDef, cx: number, cy: number): boolean;         // 地図の外は false
export function groundAt(stage: StageDef, sx: number, sy: number): Ground | null;   // 小マスの番号。新しい地面の無い地形は null
export function edgeShape(q: Quarter, isOutside: (dx: number, dy: number) => boolean): EdgeShape;
// ground-art.ts
export type Layer = { art: string; quarter?: Quarter };                  // art は拡張子の無い画像名（例 'ground-grass_0'）
export function groundLayers(stage: StageDef, sx: number, sy: number): Layer[]; // 下から順
// stand-art.ts
export type Stand = { art: string; x: number; bottom: number; foot: number };   // x=絵の真ん中、bottom=絵の下の端、foot=並べる順の足もと（どれもマップの px）
export function standsOf(stage: StageDef): Stand[];                      // foot の小さい順
export function hasNewArt(t: Terrain): boolean;                          // false なら今の絵を敷く
```

規則:

- `groundAt`: `plain`・`tree`・`rock` → `grass`、`forest` → `undergrowth`、`dirt`・`gravel`・`gravel-wet`・`water`・`ford` はそのまま、ほか（村・壁・家・テントなど）は `null`
- ふちの重なり（下の層 ← 上に重ねるふち）: `grass` ← `undergrowth_*`、`gravel` ← `gravel_wet_*`（隣が `gravel` のとき）、`ford` ← `water_*`（隣が `ford` のとき）。`dirt`・`gravel`・`gravel-wet` は隣が `grass`・`undergrowth` の側に `fringe_grass_*`、`water`・`ford` は隣が水でない側に `shore_mud_fresh_*`
- 地図の外は端のマスと同じ地面として扱う（端に岸やふちを作らない）。隣が `null` の所にもふちを作らない
- 明るい草: 見本の式 `sin(0.4x+0.16y) + sin(0.45y−0.13x+1.3) + sin(0.24(x+y)+0.6) > 0.9`（x・y は小マス）。`null` のマスから 1 小マス以内には作らない
- 飾り: `plain` の小マスの 60 分の 6（花 2・草むら 3・小石 1）。`undergrowth` は 6 分の 5（シダ 2・草むら 3）
- 木: 北のマスが `canStand` でなく、かつ（いちばん北の行 または `(cx + cy) % 2 === 0`）なら高い木 `stand-tree_*`、ほかは茂み `stand-bush_*` を 2〜3 個。位置のずれは横 ±4px・縦 ±2px まで
- 岩: 1 マスに `stand-boulder_*` を 1 つ

- [ ] **Step 1: 失敗するテストを書く**

```ts
// field.test.ts
it('ふちの 形', () => {
  const out = (...cells: string[]) => (dx: number, dy: number) => cells.includes(`${dx},${dy}`);
  expect(edgeShape('nw', out('0,-1', '-1,0'))).toBe('outer');
  expect(edgeShape('nw', out('0,-1'))).toBe('h');
  expect(edgeShape('nw', out('-1,0'))).toBe('v');
  expect(edgeShape('nw', out('-1,-1'))).toBe('inner');
  expect(edgeShape('nw', out('1,0'))).toBe('open');
});
it('legend の 無い ステージの 地面は null', () => { expect(groundAt(noLegendStage, 0, 0)).toBeNull(); });

// ground-art.test.ts（'.'=plain, 'r'=dirt の 3×3 マスの小さなステージで）
it('道は 草の側に 草のふちを 重ねる', () => {
  // 真ん中だけ r。小マス (2,2) は北と西が草
  expect(groundLayers(road, 2, 2)).toContainEqual({ art: 'ground-fringe_grass_outer', quarter: 'nw' });
});
it('地図の端には 岸も ふちも 作らない', () => {
  // 全部 ~ の地図
  expect(groundLayers(allWater, 0, 0).some((l) => l.art.includes('shore'))).toBe(false);
});
it('同じマスは いつも 同じ絵', () => { expect(groundLayers(road, 3, 1)).toEqual(groundLayers(road, 3, 1)); });

// stand-art.test.ts（本物の 20 ステージで）
it('すぐ北に 人が 立てる木は 低い茂み', () => {
  for (const { stage, cx, cy } of treeCells) {
    if (!canStand(stage, cx, cy - 1)) continue;
    const here = standsOf(stage).filter((s) => Math.floor(s.x / 32) === cx && Math.floor((s.foot - 1) / 32) === cy);
    expect(here.length).toBeGreaterThan(0);
    expect(here.every((s) => s.art.startsWith('stand-bush_'))).toBe(true);
  }
});
it('通れない 木と 岩の マスには 必ず 物が ある', () => { /* 20 ステージの tree・rock の全マスで、そのマスに foot がある Stand が 1 つ以上 */ });
it('選んだ 絵は 全部 assets/images に ある', () => { /* 20 ステージの groundLayers と standsOf の art + '.png' が readdirSync('assets/images') に含まれる */ });
it('北に 人が 立てる マスの 物は、上へ 16px までしか はみ出さない', () => { /* PNG の高さから上の端を出し、マスの上の端 − 16 以上 */ });
```

コメントで書いた 3 つも、書いたとおりの検査を実装する。PNG の大きさは `sheet-size.test.ts` の `pngSize` と同じ読み方にする。

- [ ] **Step 2: 落ちることを見る** `npx vitest run src/render/terrain`
- [ ] **Step 3: 3 つのファイルを実装する**（`src/layers.test.ts` の決まりどおり、ブラウザの物に触れない）
- [ ] **Step 4: 通ることを見る** `npx vitest run src/render/terrain src/layers.test.ts`
- [ ] **Step 5: コミット** `feat: まわりのマスから地面と木の絵を選ぶ`

---

### Task 4: 地面を描きためて描く

**Files:**
- Modify: `src/render/battle/terrain.ts`（`drawTerrain`）

**Interfaces:**
- Consumes: `groundLayers`・`groundAt`・`hasNewArt`（Task 3）、`allLoaded`（`src/render/images.ts`）
- Produces: `drawTerrain(ctx, state, images)` の形は変えない

- [ ] **Step 1: 実装する**
  - ステージの定義（`StageDef`）を鍵にした `WeakMap` に、マップの大きさの canvas を 1 枚持つ
  - 小マスごとに `groundLayers` を重ねる。`hasNewArt` が false のマスは、今の絵を今と同じ敷き方で描く
  - 全部の画像が読めるまでは描きためず、その回は毎回描く。読めない画像の層は飛ばし、地面の層が 1 枚も描けないマスは今の単色
- [ ] **Step 2: `npm test`・`npx tsc --noEmit`・`npm run shots -- --out out/terrain-step1/task4`。** 木と岩はまだ出ず、地面だけになるのが正しい。道のふち・川岸・浅瀬の境目を見本の画面と見比べる
- [ ] **Step 3: コミット** `feat: 地面をステージごとに描きためて描く`

---

### Task 5: 物とユニットを奥から描く

**Files:**
- Create: `src/render/terrain/draw-order.ts`、Test: `src/render/terrain/draw-order.test.ts`
- Modify: `src/render/battle/draw-battle.ts`、`src/render/battle/units.ts`（`drawUnits`）、`src/render/battle/terrain.ts`（`drawStand` を足す）

**Interfaces:**
- Consumes: `Stand`・`standsOf`
- Produces:

```ts
export type Drawn = { kind: 'stand'; stand: Stand } | { kind: 'unit'; unit: Unit };
/** 奥から描く順。飛ぶユニットは最後。同じ足もとなら物が先、ユニットどうしは元の並び順 */
export function drawOrder(stands: Stand[], units: { unit: Unit; footY: number }[]): Drawn[];
// terrain.ts
export function drawStand(ctx: CanvasRenderingContext2D, stand: Stand, images: ImageCache): void;
```

- [ ] **Step 1: 失敗するテストを書く**

```ts
it('足もとが 奥の物から 描く', () => {
  const order = drawOrder([stand(64)], [u('a', 80), u('b', 40)]);
  expect(ids(order)).toEqual(['b', 'stand', 'a']);
});
it('足もとが 同じなら 物が 先', () => { expect(ids(drawOrder([stand(64)], [u('a', 64)]))).toEqual(['stand', 'a']); });
it('飛ぶユニットは 木の上に いても 最後', () => {
  expect(ids(drawOrder([stand(64)], [u('piko', 40, { flying: true }), u('a', 80)]))).toEqual(['stand', 'a', 'piko']);
});
it('ユニットどうしの 足もとが 同じなら 元の 並び順', () => { expect(ids(drawOrder([], [u('a', 64), u('b', 64)]))).toEqual(['a', 'b']); });
```

- [ ] **Step 2: 落ちることを見る** `npx vitest run src/render/terrain/draw-order.test.ts`
- [ ] **Step 3: 実装する**
  - `drawUnits` から、1 体ぶんを描く関数を取り出し、`phase` は `'bodies' | 'marks'` だけにする（`'all'` をやめる。`drawUnitFigure` の `'all'` は `unit-view` が使うので残す）
  - `footY` は、そのとき表示している足もと（`displayPos`）を使う。点滅中の倒れた仲間も同じ順に入れる
  - `drawBattle` の順: 地面 → 訪れた村 →（明るいステージだけ: 魔法の円・勝利の印・目的地・つなぐ線）→ `drawOrder` の順に物と体 →（暗いステージだけ: 膜・明かり → 魔法の円・勝利の印・目的地・つなぐ線）→ ユニットの印
  - 物は、マップの範囲で切り抜いて描く（左右の余白へ葉を出さない）
- [ ] **Step 4: `npm test`・`npx tsc --noEmit`・`npm run unit-view`** が通ることを見る
- [ ] **Step 5: コミット** `feat: 木と岩をマスからはみ出して描き、奥の物から順に描く`

---

### Task 6: 全ステージの画面と速さを確かめ、文書を直す

**Files:**
- Modify: `README.md`（「マスの文字」「タイル画像」「アセットの大きさの規約」の「まだ仕組みが無い」の行、「構成」）、`CLAUDE.md`（`ground-tiles.json` の行）、`HANDOVER.md`（`## 進捗`）、`pixel-asset-forge/ISSUES.md:63`（森のふちの行。崖は工程 3 まで残す）

- [ ] **Step 1: 20 ステージの配置の画面を撮る。** 使い捨てスクリプトを `out/terrain-step1/` に置く。見本で使った `out/terrain-mock/mock-shots.ts` と `patchmain.py` のやり方（`?shot&trial=<ステージ>`）でよいが、本体の `src/main.ts` に撮影用の入り口を残さない。`deviceScaleFactor` は 2
- [ ] **Step 2: 1 枚ずつ見る。** 12・14 は見本と見比べる。欠けた絵、直角のまま残った草と道の境目、列に見える木、今の絵のマスとのつなぎ目（特に村・壁・家のまわり）を探し、見つけたら直す
- [ ] **Step 3: 立ち位置の場面を撮る。** 高い木の左右、茂みの真後ろ、岩の真後ろと手前、川岸、ピコが木の上。人の頭と HP バーが見えること。暗い 8 は明かりの内と外
- [ ] **Step 4: やり直しと移動。** ステージ 12 → 負けて挑み直す → 14 と進め、前の地面が残らないことを見る
- [ ] **Step 5: 速さ。** ステージ 14 の戦闘で `drawBattle` 300 回の平均時間を、`develop` と同じ条件で測る。Expected: `develop` 以下。超えたら `drawStand` の回数と描きためを見直す
- [ ] **Step 6: Task 1 の Step 5 の突き合わせをもう一度流し、差 0 を確かめる**
- [ ] **Step 7: 文書を直し、`npm run test:full`・`npm run build`・forge の検査とテストを通す**
- [ ] **Step 8: コミット** `docs: 地形の描き方と工程 1 の結果を書く`
- [ ] **Step 9: 依頼者に見せる。** ステージ 1・3・4・12・14 と、暗い 8 を、作業の前と左右に並べたページを Artifact で作る（画像は data URI）。新しく描いた岩は、拡大した絵も載せる。OK をもらうまで push・PR をしない
