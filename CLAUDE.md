# CLAUDE.md

character-tactics で作業する際の指針。プロジェクトの詳細(構成・操作・コンテンツの足しかた)は docs/development.md を参照。

## コミットメッセージ

- Conventional Commits(`feat:` / `fix:` / `refactor:` / `test:` / `docs:` / `chore:`) + 日本語の要約
- 要約は**通常の日本語(漢字仮名交じり)で書く。ひらがなのみに統一する必要はない**
- ゲーム内 UI の表示文字列は**漢字仮名交じり(常用漢字中心、ルビなし)で書く**。総ひらがなに統一しない。低学年でも読める語を選ぶ

## 開発コマンド

```bash
npm install
npm run dev     # 開発サーバ
npm test        # ユニットテスト (Vitest)。ステージを最後まで遊ばせる遅いテスト（*.slow.test.ts）は流さない（約 35 秒）
npm run test:full # 遅いテストも含めて全部（約 37 秒。本番反映の CI が流す）
npm run build   # 型チェック + 本番ビルド (out/play/character-tactics/)
npm run balance # ステージの難易度を測る（想定レベルのセーブ・ランダムな編成で 1 回目の結果を表にする。既定は 40 シード・全ステージで約 2 分。`-- --stages stage3 --seeds 5` のように絞る。`--through` で通し（通しの負けの表も出る）、`--check` で帯の外があれば終了コード 1、`--json <path>` で生の結果を書く。docs/development.md「難易度を測る」）
npm run hits -- <stageId> # そのステージの敵を、想定レベルの仲間の通常の攻撃で倒す回数を出す（enemyLevel を決める目安は 2〜4 回）
npm run balance:report -- <json>... # balance の --json の結果を集計して表を出す
# GitHub Actions の balance は手で始めたときだけ流れる（Actions の画面の Run workflow。ステージごと・通しの束ごとに並べて動かし、表を job summary に出す）
npm run unit-view # ユニットの絵をゲームの描画で描き、シートと画素で照らし合わせる（CHROME が要る。docs/development.md「ユニットの絵を確かめる」）
npm run story:page # 会話の通し読みのページ（1 つの HTML）を書く（`-- --from 1 --to 20 --out <html>`。docs/development.md「セリフ」）
npm run shots   # 全画面の撮影（`?shot`。CHROME が要る。`-- --out <dir>` で出力先。台本は tools/shots-scenario.ts。docs/development.md「全画面の撮影と画素の比べ」）
npm run shots:compare -- <a> <b> # 撮った 2 つのフォルダを画素で比べる（終了コード 0 = 全画面で一致）
```

## テスト方針

描画コード(Canvas2D)にはユニットテストを書かない。テストは純ロジックとレイアウト計算に寄せ、見た目は docs/development.md の CDP 手順(ヘッドレスブラウザ)で目視確認する。

## プルリクエスト

- PR の説明は `.github/pull_request_template.md` の5項目（概要・変更点・結果・リスク・確かめたこと）で書く（2026-10-05 依頼者と決めた。PR #28 で使った項目）
- PR は依頼者の指示があったときだけ作る

## ドット絵の確認の道具（2026-11-03 依頼者）

- `pixel-asset-forge/` の確認の道具は、依頼者が絵を1枚ずつ確かめなくて済むように作っている。道具で落ちたら、道具に従って絵を直して通す。直してよいか、道具の判定を変えてよいかを、途中で依頼者に聞かない
- `pixel-asset-forge/ISSUES.md` に記録済みの原因で落ちたときは、絵を変えず、ISSUES.md に記録して、その記録を添えて完成品を見せる
- 依頼者には、道具に従って直し終えた完成品を見せる。詳しくは `pixel-asset-forge/CLAUDE.md` の「確認の道具で落ちたら、道具に従って絵を直す」
- `ground-tiles.json`（リポジトリ直下）は、ステージの歩ける地面に敷くタイル（`assets/stages/*.json` の凡例で `walkable: true` の地形の地面の絵）の、`build/` からのパスの一覧。歩ける地面の絵を足したら、ここにも足す。`pixel-asset-forge/` で `.venv/bin/python tools/ground_check.py ../ground-tiles.json`（`../` は forge から見たリポジトリ直下）が、ユニットの輪郭の色がこれらのタイルの主な色から離れているかを見る（2026-11-29 依頼者）

## イラストの道具

- `illust-asset-forge/` の作業は `illust-asset-forge/CLAUDE.md` に従う（顔グラなどのイラストを Colab で生成する道具。forge のコピー）
- エンジン・道具・画風・テンプレートを直したら、`illust-asset-forge/UPSTREAM.md` に 1 行足す

## ドキュメントの扱い

- `docs/superpowers/`(specs / plans)は作成時点のログ。後から実装や運用が変わっても遡って更新しない
- `docs/superpowers/ledgers/` は進捗台帳（`.superpowers/sdd/<計画>/progress.md`）の写し。これもログ。計画を終えたら、その計画の台帳をここに写してコミットする
- 最新の状態を表す正典は README.md・docs/development.md とこのファイル。実装・手順・制約が変わったら更新するのはこの2つ
- 会話・セリフを書く・直すときは、先に `docs/story/` の 2 つ（`story.md`・`characters.md`）を読む。物語と人物の正典はここ

## ブランチとプレビュー

- 機能ブランチから `develop` への PR を最初に作る。`develop` にマージすると、Cloudflare Access の受付の後ろに確認用のプレビューが固定の URL に自動で上がる（`.github/workflows/preview.yml`）
- 本番に出すときは、`develop` から `main` への PR をマージする（`deploy.yml` が本番に出す）
- `preview.yml` は `develop` への push だけで動き、`wrangler deploy` は書かない。`wrangler.toml` の `preview_urls = true` は確認用プレビューのためで、本番の `workers.dev` は開かない
- `develop` ができるまでの最初の PR（プレビューの導入そのもの）だけは `main` に向ける
