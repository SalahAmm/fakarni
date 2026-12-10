"""Generate the Fakarni / MyLife VIP app icons without external services."""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

OLIVE = (47, 64, 54, 255)
CREAM = (250, 246, 240, 255)
GOLD = (185, 137, 74, 255)


def draw_mark(size: int, safe: bool = False) -> Image.Image:
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    pad = int(size * (0.2 if safe else 0.0))
    radius = int(size * 0.24)
    draw.rounded_rectangle(
        (pad, pad, size - pad, size - pad),
        radius=radius,
        fill=OLIVE,
    )
    inset = pad + int(size * 0.2)
    width = max(2, int(size * 0.035))
    # Mattress frame
    draw.rounded_rectangle(
        (inset, int(size * 0.44), size - inset, int(size * 0.7)),
        radius=int(size * 0.06),
        outline=CREAM,
        width=width,
    )
    # Tufting lines
    for index in range(1, 4):
        x = inset + int((size - 2 * inset) * index / 4)
        draw.line(
            (x, int(size * 0.48), x, int(size * 0.66)),
            fill=CREAM,
            width=max(1, width // 2),
        )
    # Gold base line
    draw.rounded_rectangle(
        (inset, int(size * 0.75), size - inset, int(size * 0.75) + width * 2),
        radius=width,
        fill=GOLD,
    )
    return image


def save_icon(name: str, size: int, safe: bool = False) -> None:
    draw_mark(size, safe).save(OUT / name)


save_icon("icon-192.png", 192)
save_icon("icon-512.png", 512)
save_icon("maskable-512.png", 512, safe=True)
save_icon("apple-touch-icon.png", 180)
save_icon("badge-72.png", 72)


def save_badge() -> None:
    image = Image.new("RGBA", (72, 72), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((10, 30, 62, 50), radius=5, fill=(255, 255, 255, 255))
    for index in range(1, 4):
        x = 10 + int(52 * index / 4)
        draw.line((x, 33, x, 47), fill=(0, 0, 0, 0), width=2)
    image.save(OUT / "badge-72.png")


save_badge()

# Browser tab icon
favicon = draw_mark(64)
favicon.save(ROOT / "app" / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
print("icons generated")
