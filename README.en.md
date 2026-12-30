# Roland and the Knights of the Oath (ロランと 誓いの 騎士団, character-tactics)

A real-time strategy game for ages 6 to 10: lead Prince Roland and his friends through a story and storm the enemy base.

*[日本語の README](README.md)*

▶ [Play](https://ankardo.com/play/character-tactics/) (phone in portrait or PC; free, with no ads or sign-up; in Japanese)

<img src="https://ankardo.com/screenshots/character-tactics/01.png" width="280" alt="Roland and the Knights of the Oath">

## How to play

- Choose a friend and move them; they fight on their own when an enemy is near
- Tap a face at the bottom to use that friend's special move
- Walk to a village to hear its story, and sometimes gain a new friend
- You pick who joins each battle, and they grow stronger with experience

## Development

Written in TypeScript with Vite. You need Node.js 22 or later.

```bash
npm ci
npm run dev     # development server
npm test        # tests
npm run build   # type check and build
```

| Path | Contents |
|---|---|
| `assets/` | Data for stages, friends, enemies, and dialogue, plus the art |
| `src/core/` | Battle and story rules |
| `src/engine/` | Loading and checking the data |
| `src/screens/`・`src/render/` | Each screen, and drawing |
| `src/balance/` | The program that measures difficulty |

GitHub Actions publishes a preview when changes are merged to `develop`, and the live version when they are merged to `main`.

## Documentation (in Japanese)

- [Development guide](docs/development.md): detailed rules, and how to build and check the game
- [`docs/story/`](docs/story/): the story and characters
- [`CLAUDE.md`](CLAUDE.md): the rules Claude follows

## License and credits

- Character illustrations: made with an image generation AI (Animagine XL 4.0) through [illust-asset-forge](https://github.com/akabee0161/illust-asset-forge)
- Pixel art: made with [pixel-asset-forge](https://github.com/akabee0161/pixel-asset-forge)
