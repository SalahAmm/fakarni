"""Generate the «نهار» PWA icons from a simple brand mark.

Run from the repo root:
    python scripts/generate-icons.py

Outputs public/icons/{icon-192,icon-512,maskable-512,apple-touch-icon,badge-72}.png
and app/favicon.ico. The mark is a white M on the brand-deep plate with the
plaque's yellow accent; no gradients, no external assets.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

BG = "#1428A1"
WHITE = "#FFFFFF"
YELLOW = "#F5C400"
S = 1024

FONT_CANDIDATES = [
    r"C:\Windows\Fonts\segoeuib.ttf",
    r"C:\Windows\Fonts\arialbd.ttf",
    r"C:\Windows\Fonts\calibrib.ttf",
    "DejaVuSans-Bold.ttf",
]


def load_font(size: int) -> ImageFont.FreeTypeFont:
    for candidate in FONT_CANDIDATES:
        try:
            return ImageFont.truetype(candidate, size)
        except OSError:
            continue
    return ImageFont.load_default()


def mark(size: int = S, scale: float = 1.0) -> Image.Image:
    img = Image.new("RGB", (size, size), BG)
    draw = ImageDraw.Draw(img)

    font_size = int(size * 0.55 * scale)
    font = load_font(font_size)
    text = "M"
    bbox = draw.textbbox((0, 0), text, font=font)
    text_w = bbox[2] - bbox[0]
    text_h = bbox[3] - bbox[1]
    cx = size / 2
    cy = size / 2 - size * 0.02
    draw.text(
        (cx - text_w / 2 - bbox[0], cy - text_h / 2 - bbox[1]),
        text,
        font=font,
        fill=WHITE,
    )

    # Yellow feather dot at the top-right of the M.
    radius = size * 0.035 * scale
    dot_x = cx + text_w * 0.42
    dot_y = cy - text_h * 0.42
    draw.ellipse(
        (dot_x - radius, dot_y - radius, dot_x + radius, dot_y + radius),
        fill=YELLOW,
    )

    # Yellow baseline under the mark.
    bar_w = text_w * 0.9
    bar_h = size * 0.018 * scale
    bar_x = cx - bar_w / 2
    bar_y = cy + text_h / 2 + size * 0.07 * scale
    draw.rounded_rectangle(
        (bar_x, bar_y, bar_x + bar_w, bar_y + bar_h),
        radius=bar_h / 2,
        fill=YELLOW,
    )
    return img


def badge() -> Image.Image:
    size = S
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font = load_font(int(size * 0.62))
    bbox = draw.textbbox((0, 0), "M", font=font)
    text_w = bbox[2] - bbox[0]
    text_h = bbox[3] - bbox[1]
    draw.text(
        (size / 2 - text_w / 2 - bbox[0], size / 2 - text_h / 2 - bbox[1]),
        "M",
        font=font,
        fill=WHITE,
    )
    return img


def main() -> None:
    icon = mark()
    for name, size in (
        ("icon-512.png", 512),
        ("icon-192.png", 192),
        ("apple-touch-icon.png", 180),
    ):
        icon.resize((size, size), Image.LANCZOS).save(OUT / name)

    mark(scale=0.82).resize((512, 512), Image.LANCZOS).save(OUT / "maskable-512.png")
    badge().resize((72, 72), Image.LANCZOS).save(OUT / "badge-72.png")
    # Next's ICO decoder requires RGBA PNG payloads; RGB fails the build.
    icon.convert("RGBA").resize((64, 64), Image.LANCZOS).save(
        ROOT / "app" / "favicon.ico",
        format="ICO",
        sizes=[(32, 32), (48, 48), (64, 64)],
    )

    print("wrote", OUT)
    for path in sorted(OUT.glob("*.png")):
        print(path.name, path.stat().st_size)


if __name__ == "__main__":
    main()
