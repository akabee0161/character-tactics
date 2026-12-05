#!/usr/bin/env python3
"""ユニットの輪郭の色が、ゲームの地のタイルの主な色から離れているかを確かめる（2026-11-29 依頼者）。

    .venv/bin/python tools/ground_check.py ../ground-tiles.json

ユニットは暗い輪郭で縁取られている。輪郭が地のタイルの色に近いと、ユニットの形が地に溶けて見えなくなる。
地のタイル（ステージで歩けるタイル）の主な色（不透明な画素の面積の 8% 以上）と、輪郭の色との差
（赤・緑・青の差の絶対値の和）が 50 未満なら落とす。

- 地のタイルの一覧はゲーム側が持つ JSON（例: ground-tiles.json）。`{"tiles": ["tile/plain.png", ...]}`。
  値は build/ からの相対パス（先に tools/export.py などで build/ を作る）。forge は汎用なので、どのタイルが
  地かはゲーム側が決める
- 輪郭の色はパレットの用途の色 contour から読む（--outline '#rrggbb' で上書きできる）
- 確認ページ（compose_page.py）の地の色とは関係しない。確認ページの地の色は見た目の都合で選んでよい
  （2026-11-29 まで、地の色 1 色とパレット全色を比べるテストがあり、絵の内側の色まで落としていた。やめた）

終了コード: 0 通る、1 輪郭に近い主な色がある、2 入力の誤り（JSON・PNG・色）。
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
from collections import Counter
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))

from gridfile import REPO_ROOT, GridError, load_palette  # noqa: E402

MIN_GAP = 50
MAIN_SHARE = 0.08
OPAQUE = 200
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


class GroundError(Exception):
    """入力の誤り（終了コード 2）。"""


def gap(a: tuple[int, int, int], b: tuple[int, int, int]) -> int:
    return sum(abs(x - y) for x, y in zip(a, b))


def hex_of(rgb: tuple[int, int, int]) -> str:
    return "#%02x%02x%02x" % tuple(rgb)


def parse_hex(text: str) -> tuple[int, int, int]:
    if not HEX.match(text):
        raise GroundError(f"--outline: #rrggbb の形でない: {text!r}")
    return tuple(int(text[i:i + 2], 16) for i in (1, 3, 5))


def main_colours(path: Path, share: float) -> list[tuple[tuple[int, int, int], float]]:
    """不透明な画素の面積が share 以上の色（面積の多い順）と、その割合。"""
    try:
        image = Image.open(path).convert("RGBA")
    except OSError as exc:
        raise GroundError(f"{path}: 読めない: {exc}") from None
    counts: Counter = Counter()
    for n, px in image.getcolors(maxcolors=image.width * image.height):
        if px[3] >= OPAQUE:
            counts[px[:3]] += n
    total = sum(counts.values())
    if not total:
        raise GroundError(f"{path}: 不透明な画素が無い")
    return [(colour, n / total) for colour, n in counts.most_common() if n / total >= share]


def load_tiles(path: Path) -> list[str]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except OSError as exc:
        raise GroundError(f"{path}: 読めない: {exc}") from None
    except json.JSONDecodeError as exc:
        raise GroundError(f"{path}: JSON として読めない: {exc}") from None
    if not isinstance(data, dict) or set(data) != {"tiles"}:
        raise GroundError(f'{path}: {{"tiles": [...]}} の形でない')
    tiles = data["tiles"]
    if not isinstance(tiles, list) or not tiles or not all(isinstance(t, str) and t for t in tiles):
        raise GroundError(f"{path}: tiles は空でない文字列の配列でなければならない")
    if len(set(tiles)) != len(tiles):
        raise GroundError(f"{path}: tiles に同じタイルが 2 回ある")
    return tiles


def check(tiles_file: Path, build: Path, outline: tuple[int, int, int], min_gap: int, share: float):
    """(通った行, 落ちた行) の文言。"""
    ok, ng = [], []
    for tile in load_tiles(tiles_file):
        path = build / tile
        if not path.is_file():
            raise GroundError(f"{path}: タイルの PNG が無い（先に build/ を作る）")
        for colour, part in main_colours(path, share):
            g = gap(colour, outline)
            line = f"{tile} {hex_of(colour)}（面積 {part * 100:.0f}%）と輪郭 {hex_of(outline)} の差 {g}"
            (ok if g >= min_gap else ng).append(line)
    return ok, ng


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("tiles", type=Path, help='地のタイルの一覧 JSON（{"tiles": ["tile/plain.png", ...]}）')
    parser.add_argument("--build", type=Path, default=REPO_ROOT / "build", help="タイルの PNG の置き場（既定は build/）")
    parser.add_argument("--outline", help="輪郭の色 #rrggbb（省略時はパレットの contour）")
    parser.add_argument("--min-gap", type=int, default=MIN_GAP, help=f"輪郭との差の下限（既定 {MIN_GAP}）")
    parser.add_argument("--main-share", type=float, default=MAIN_SHARE, help=f"主な色とみなす面積の割合（既定 {MAIN_SHARE}）")
    args = parser.parse_args(argv)
    if not (math.isfinite(args.main_share) and 0 < args.main_share <= 1):
        print(f"error: --main-share は 0 より大きく 1 以下の数でなければならない: {args.main_share}", file=sys.stderr)
        return 2
    try:
        outline = parse_hex(args.outline) if args.outline else tuple(load_palette()["contour"][:3])
        ok, ng = check(args.tiles, args.build, outline, args.min_gap, args.main_share)
    except GroundError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    except (GridError, KeyError) as exc:
        print(f"error: パレットから輪郭の色（contour）を読めない: {exc}", file=sys.stderr)
        return 2
    for line in ok:
        print(f"ok   {line}")
    for line in ng:
        print(f"FAIL {line}（{args.min_gap} 以上にする）")
    if ng:
        print(f"輪郭に近い地の色: {len(ng)} 件")
        return 1
    print(f"地のタイルの主な色は、輪郭から離れている: ok（{len(ok)} 色）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
