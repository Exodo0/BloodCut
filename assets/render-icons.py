"""Create the desktop icon sizes from the BloodCut blood-moon artwork."""

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent


def render():
    with Image.open(ROOT / "blood-moon-hero.png") as source:
        source = source.convert("RGBA")
        size = min(source.size)
        # The moon is slightly right of center in the cover artwork.
        left = min(source.width - size, max(0, round(source.width * .55 - size / 2)))
        top = (source.height - size) // 2
        icon = source.crop((left, top, left + size, top + size))
    mask = Image.new("L", icon.size)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, size - 1, size - 1), radius=round(size * .20), fill=255
    )
    icon.putalpha(mask)
    return icon


if __name__ == "__main__":
    icon = render()
    icon.resize((512, 512), Image.Resampling.LANCZOS).save(ROOT / "bloodcut-icon.png")
    icon.resize((256, 256), Image.Resampling.LANCZOS).save(
        ROOT / "bloodcut.ico",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
