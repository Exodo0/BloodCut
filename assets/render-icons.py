"""Render BloodCut's vector icon geometry to PNG and ICO (requires Pillow)."""

from pathlib import Path
from PIL import Image, ImageDraw


OUT = Path(__file__).resolve().parent
SCALE = 4
SIZE = 256 * SCALE


def curve(start, controls, end, steps=32):
    points = []
    for i in range(1, steps + 1):
        t = i / steps
        u = 1 - t
        points.append(tuple(u**3 * start[k] + 3*u*u*t * controls[0][k]
                            + 3*u*t*t * controls[1][k] + t**3 * end[k]
                            for k in range(2)))
    return points


def path(start, segments):
    points = [start]
    for segment in segments:
        if len(segment) == 2:
            points.append(segment)
        else:
            points.extend(curve(points[-1], (segment[0], segment[1]), segment[2]))
    return [(round(x * SCALE), round(y * SCALE)) for x, y in points]


def gradient(a, b):
    small = Image.new("RGB", (256, 256))
    small.putdata([tuple(round(a[k] + (b[k] - a[k]) * (x+y) / 510)
                         for k in range(3))
                   for y in range(256) for x in range(256)])
    return small.resize((SIZE, SIZE), Image.Resampling.BICUBIC).convert("RGBA")


def render():
    tile = Image.new("L", (SIZE, SIZE))
    ImageDraw.Draw(tile).rounded_rectangle(
        (2*SCALE, 2*SCALE, 254*SCALE, 254*SCALE), radius=56*SCALE,
        fill=255, outline=128, width=2*SCALE)
    image = gradient((40, 36, 45), (16, 15, 21))
    image.putalpha(tile)
    mark = Image.new("L", (SIZE, SIZE))
    draw = ImageDraw.Draw(mark)
    upper = path((65, 53), [(148, 53), ((176, 53), (192, 68), (192, 90)),
                           ((192, 102), (186, 111), (175, 118)), (65, 139)])
    upper_hole = path((96, 80), [(96, 112), (143, 103),
        ((154, 101), (160, 96), (160, 89)), ((160, 82), (154, 80), (144, 80))])
    lower = path((65, 150), [(175, 129), ((192, 135), (201, 147), (201, 165)),
                            ((201, 189), (183, 203), (151, 203)), (65, 203)])
    lower_hole = path((96, 165), [(96, 176), (150, 176),
        ((163, 176), (169, 172), (169, 164)), ((169, 157), (164, 154), (155, 153))])
    for outline, hole in [(upper, upper_hole), (lower, lower_hole)]:
        draw.polygon(outline, fill=255)
        draw.polygon(hole, fill=0)
    color = gradient((255, 132, 114), (237, 62, 81))
    color.putalpha(mark)
    return Image.alpha_composite(image, color)


if __name__ == "__main__":
    icon = render()
    icon.resize((512, 512), Image.Resampling.LANCZOS).save(OUT / "bloodcut-icon.png")
    icon.resize((256, 256), Image.Resampling.LANCZOS).save(
        OUT / "bloodcut.ico",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
