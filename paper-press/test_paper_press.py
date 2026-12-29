import unittest
from paper_press import sample, Roll


class PaperPressTests(unittest.TestCase):
    def test_rolls_and_plates(self):
        for width in (384, 448):
            roll = sample(width)
            mono = roll.render()
            self.assertEqual((mono.width, mono.mode), (width, "1"))
            for color in ("C", "M"):
                image = roll.render(color)
                self.assertEqual(image.mode, "CMYK")
                pixels = {value for count, value in image.getcolors()}
                spot = (255,0,0,0) if color == "C" else (0,255,0,0)
                self.assertEqual(pixels, {(0,0,0,0), (0,0,0,255), spot})
                self.assertEqual(image.convert("RGB").convert("L").point(
                    lambda v: 255 if v == 255 else 0, "1").tobytes(), mono.tobytes())

    def test_long_roll(self):
        roll = Roll()
        for i in range(80):
            roll.line(str(i))
        self.assertGreater(roll.render().height, 2048)
        with self.assertRaises(ValueError):
            roll.line("X" * 100)
        with self.assertRaises(ValueError):
            roll.render("CM")


if __name__ == "__main__":
    unittest.main()
