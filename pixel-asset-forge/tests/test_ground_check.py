"""Checks for tools/ground_check.py（輪郭の色と、地のタイルの主な色の差）。"""
from __future__ import annotations

import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))

from ground_check import main  # noqa: E402

OUTLINE = "#1a1228"


class GroundCheckTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.build = self.root / "build"
        (self.build / "tile").mkdir(parents=True)

    def tile(self, name: str, colours: list[tuple[tuple[int, int, int], int]], alpha: int = 255) -> None:
        """colours: (色, 画素数)。横に並べた 1 行の PNG にする（テストは assets/ の絵を読まない）。"""
        pixels = [colour + (alpha,) for colour, count in colours for _ in range(count)]
        image = Image.new("RGBA", (len(pixels), 1))
        image.putdata(pixels)
        image.save(self.build / "tile" / name)

    def tiles_file(self, tiles) -> Path:
        path = self.root / "ground-tiles.json"
        path.write_text(json.dumps({"tiles": tiles}), encoding="utf-8")
        return path

    def run_main(self, *extra: str, tiles=("tile/a.png",)) -> tuple[int, str]:
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            code = main([str(self.tiles_file(list(tiles))), "--build", str(self.build), "--outline", OUTLINE, *extra])
        return code, out.getvalue()

    def test_a_tile_far_from_the_outline_passes(self):
        self.tile("a.png", [((79, 140, 54), 10)])
        code, out = self.run_main()
        self.assertEqual(code, 0, out)
        self.assertIn("地のタイルの主な色は、輪郭から離れている: ok", out)

    def test_a_main_colour_close_to_the_outline_fails(self):
        self.tile("a.png", [((0x1a, 0x12, 0x30), 6), ((79, 140, 54), 4)])  # 輪郭との差 8
        code, out = self.run_main()
        self.assertEqual(code, 1)
        self.assertIn("FAIL tile/a.png #1a1230（面積 60%）と輪郭 #1a1228 の差 8", out)

    def test_a_gap_of_exactly_the_minimum_passes(self):
        self.tile("a.png", [((0x1a + 50, 0x12, 0x28), 10)])  # 差 50
        code, out = self.run_main()
        self.assertEqual(code, 0, out)

    def test_a_small_area_colour_is_not_a_main_colour(self):
        # 面積 8% 未満の色（タイルの飾り）は見ない。主な色の 8% 以上だけ
        self.tile("a.png", [((0x1a, 0x12, 0x30), 1), ((79, 140, 54), 99)])
        code, out = self.run_main()
        self.assertEqual(code, 0, out)
        code, out = self.run_main("--main-share", "0.005")
        self.assertEqual(code, 1, out)

    def test_transparent_pixels_are_not_counted(self):
        image = Image.new("RGBA", (4, 1), (0x1a, 0x12, 0x30, 0))  # 透明（色は輪郭に近いが、見ない）
        image.putpixel((0, 0), (79, 140, 54, 255))
        image.save(self.build / "tile" / "a.png")
        code, out = self.run_main()
        self.assertEqual(code, 0, out)

    def test_every_listed_tile_is_checked(self):
        self.tile("a.png", [((79, 140, 54), 10)])
        self.tile("b.png", [((0x1a, 0x12, 0x30), 10)])
        code, out = self.run_main(tiles=("tile/a.png", "tile/b.png"))
        self.assertEqual(code, 1)
        self.assertIn("ok   tile/a.png", out)
        self.assertIn("FAIL tile/b.png", out)

    def test_a_missing_png_is_an_input_error(self):
        code, out = self.run_main(tiles=("tile/none.png",))
        self.assertEqual(code, 2)
        self.assertIn("タイルの PNG が無い", out)

    def test_a_bad_list_is_an_input_error(self):
        for body, message in (("not json", "JSON として読めない"), ('{"tiles": []}', "空でない文字列の配列"),
                              ('{"tiles": ["x"], "more": 1}', "の形でない"), ('{"tiles": ["x", "x"]}', "2 回ある")):
            path = self.root / "bad.json"
            path.write_text(body, encoding="utf-8")
            out = io.StringIO()
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
                code = main([str(path), "--build", str(self.build), "--outline", OUTLINE])
            self.assertEqual(code, 2, body)
            self.assertIn(message, out.getvalue())

    def test_a_main_share_out_of_range_is_an_input_error(self):
        # 範囲外・nan だと全色が除外され、比べないまま ok になる（CodeRabbit の指摘、PR #76）
        self.tile("a.png", [((79, 140, 54), 10)])
        for value in ("0", "-0.1", "1.1", "nan", "inf"):
            out = io.StringIO()
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
                code = main([str(self.tiles_file(["tile/a.png"])), "--build", str(self.build),
                             "--outline", OUTLINE, "--main-share", value])
            self.assertEqual(code, 2, value)
            self.assertIn("--main-share は 0 より大きく 1 以下", out.getvalue())

    def test_a_main_share_of_exactly_one_is_accepted(self):
        self.tile("a.png", [((79, 140, 54), 10)])
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            code = main([str(self.tiles_file(["tile/a.png"])), "--build", str(self.build),
                         "--outline", OUTLINE, "--main-share", "1"])
        self.assertEqual(code, 0, out.getvalue())

    def test_a_bad_outline_colour_is_an_input_error(self):
        self.tile("a.png", [((79, 140, 54), 10)])
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            code = main([str(self.tiles_file(["tile/a.png"])), "--build", str(self.build), "--outline", "red"])
        self.assertEqual(code, 2)
        self.assertIn("#rrggbb の形でない", out.getvalue())

    def test_the_default_outline_is_the_palette_contour(self):
        self.tile("a.png", [((79, 140, 54), 10)])
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            code = main([str(self.tiles_file(["tile/a.png"])), "--build", str(self.build)])
        self.assertEqual(code, 0, out.getvalue())
        self.assertIn("と輪郭 #", out.getvalue())


if __name__ == "__main__":
    unittest.main()
