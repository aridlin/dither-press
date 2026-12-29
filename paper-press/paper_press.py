"""Paper Press. Integer-dot print primitives for continuous paper."""
from pathlib import Path
from functools import lru_cache
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(os.environ.get("DITHER_PRESS_ROOT", Path(__file__).resolve().parents[1]))
ART = ROOT / "dither-press" / "art"
FACES = {"title": ART / "archivo_black.ttf", "bold": ART / "plex_bold.ttf",
         "body": Path(os.environ.get("PAPER_INK_FONT", ART / "plex_mono.ttf"))}


@lru_cache(None)
def font(face, size):
    return ImageFont.truetype(str(FACES[face]), size)


class Roll:
    def __init__(self, width=448):
        self.w = width
        self.page = Image.new("L", (width, 1024), 255)
        self.atlas = Image.open(ROOT / "original/dumbass-dither-broken-stripes.png").convert("L")
        self.y = 20
        self.start = None

    def draw(self, bottom):
        if bottom >= self.page.height:
            page = Image.new("L", (self.w, max(bottom + 1, self.page.height * 2)), 255)
            page.paste(self.page)
            self.page = page
        return ImageDraw.Draw(self.page)

    def stripe(self, x, y, width, height, row=2):
        """Use an intermediate value only as a spot-channel mask."""
        self.draw(y + height)
        for i in range(width):
            level = 1 + i * 7 // width
            for j in range(height):
                if self.atlas.getpixel((level * 8 + i % 8, row * 8 + j % 8)):
                    self.page.putpixel((x+i, y+j), 128)

    def label(self, x, y, text, size, face="body", right=None, minimum=16):
        right = self.w - 10 if right is None else right
        for n in range(size, minimum - 1, -1):
            f = font(face, n)
            l, t, r, b = f.getbbox(text)
            if r-l <= right-x:
                draw = self.draw(y+b-t)
                draw.fontmode = "1"
                draw.text((x-l, y-t), text, font=f, fill=0)
                return
        raise ValueError(f"Line too wide: {text}")

    def line(self, text, size=21, face="body", gap=7, **kw):
        self.label(12, self.y, text, size, face, **kw)
        self.y += size + gap

    def rule(self):
        self.y += 3
        self.draw(self.y).line((2, self.y, self.w-3, self.y), 0, 2)
        self.y += 10

    def masthead(self, text, title):
        for x in (3, 12, 21):
            self.draw(self.y+18).rectangle((x, self.y, x+4, self.y+17), 0)
        self.label(38, self.y, text, 19, "bold", self.w-75)
        self.stripe(self.w-68, self.y, 66, 18)
        self.y += 30
        self.line(title, 38, "title", gap=10)

    def begin(self, heading):
        if self.start is not None:
            raise ValueError("Close the previous frame first")
        self.start = self.y
        self.y += 11
        self.label(18, self.y, heading, 26, "title", self.w-16)
        self.y += 31
        self.rule()

    def end(self):
        a, b, w = self.start, self.y + 3, self.w - 2
        d = self.draw(b+1)
        d.line([(1,a),(w-14,a),(w,a+14),(w,b),(15,b),(1,b-14),(1,a)],0,3)
        d.rectangle((1,a,8,a+45),0)
        self.y = b + 15
        self.start = None

    def render(self, ink="K"):
        if self.start is not None:
            raise ValueError("Open frame")
        self.draw(self.y+10)
        img = self.page.crop((0,0,self.w,self.y+10))
        if ink == "K":
            return img.point(lambda v: 255 if v == 255 else 0, "1")
        if ink not in ("M","C"):
            raise ValueError("Choose K, M or C")
        blank = Image.new("L",img.size)
        spot = img.point(lambda v: 255 if v == 128 else 0)
        black = img.point(lambda v: 255 if v == 0 else 0)
        return Image.merge("CMYK", (spot if ink=="C" else blank,
                                    spot if ink=="M" else blank, blank, black))


def sample(width=448):
    roll = Roll(width)
    roll.masthead("PAPER PRESS  /  01", "Print proof")
    roll.begin("01   Broken stripes")
    roll.stripe(12,roll.y,roll.w-24,60)
    roll.y += 72
    roll.line("1/8                   7/8")
    roll.end()
    roll.begin("02   Type")
    roll.line("Łódź  /  Żyrardów", 28, "title")
    roll.line("012 345 6789", 36, "bold")
    roll.line("8 dots/mm   +   1-bit K")
    roll.end()
    return roll


if __name__ == "__main__":
    proof = sample()
    proof.render().save("proof.png", dpi=(203.2,203.2))
    for channel in ("C","M"):
        proof.render(channel).save(f"proof-K{channel}.tif", dpi=(203.2,203.2))
