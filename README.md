# ロランと 誓いの 騎士団 (character-tactics)

王国を裏切った騎士団長を追い、王子ロランと仲間が敵の本拠地へ攻めこむ、リアルタイムのシミュレーションゲームです。6〜10歳を対象にしています。

*A real-time strategy game for ages 6 to 10: lead Prince Roland and his friends through a story and storm the enemy base. → [English README](README.en.md)*

▶ [遊ぶ](https://ankardo.com/play/character-tactics/)（スマホの縦向き・PC。無料で、広告も登録もありません）

<img src="https://ankardo.com/screenshots/character-tactics/01.png" width="280" alt="ロランと 誓いの 騎士団の画面">

## 遊び方

- 仲間を選んで動かす。敵に近づくと、自動で戦う
- 下に並ぶ顔を押すと、その仲間が必殺技を出す
- 村へ歩かせると、村人の話を聞ける。仲間が増えることもある
- 出撃する仲間は、戦いの前に選べる。戦いで経験値がたまると、仲間が強くなる

## 開発

TypeScript と Vite で書いています。Node.js 22 以上を使います。

```bash
npm ci
npm run dev     # 開発サーバ
npm test        # テスト
npm run build   # 型の検査とビルド
```

| 場所 | 中身 |
|---|---|
| `assets/` | ステージ・仲間・敵・会話のデータと、絵 |
| `src/core/` | 戦いと物語の規則 |
| `src/engine/` | データの読み込みと検査 |
| `src/screens/`・`src/render/` | 画面ごとの動きと、描画 |
| `src/balance/` | 難しさを測るプログラム |

`develop` へのマージで確認用のプレビュー、`main` へのマージで本番に、GitHub Actions が公開します。

## 詳しい文書

- [開発の手引き](docs/development.md)：遊びの細かい決まりと、作り方・確かめ方
- [`docs/story/`](docs/story/)：物語と登場人物
- [`CLAUDE.md`](CLAUDE.md)：Claude が守る決まり

## ライセンスとクレジット

- 人物の絵: [illust-asset-forge](https://github.com/akabee0161/illust-asset-forge) を使い、画像生成 AI（Animagine XL 4.0）で作成
- ドット絵: [pixel-asset-forge](https://github.com/akabee0161/pixel-asset-forge) で作成
