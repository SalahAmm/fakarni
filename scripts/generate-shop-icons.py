"""Generate the shop-app PWA icons (ADR 0008: «المحل — ماي لايف», ink/brass).

Run from the repo root:
    python scripts/generate-shop-icons.py

Outputs public/shop/icons/{icon-192,icon-512,maskable-512,apple-touch-icon,badge-72}.png.
The mark is a brass shop awning + door on the ink plate; no gradients, no
external assets, no text (so it never depends on an installed Arabic font).
The ink plate is `#14151A` (ADR 0007 ink / ADR 0008 "ink/brass icons") so the
two installed apps are distinguishable by colour as well as glyph; the
notification badge is a white silhouette on transparent for Android.
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "shop" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

INK = "#14151A"
BRASS = "#F5C400"
WHITE = "#FFFFFF"
S = 1024


def mark(size: int = S, scale: float = 1.0) -> Image.Image:
    img = Image.new("RGB", (size, size), INK)
    draw = ImageDraw.Draw(img)
    cx = size / 2

    def s(value: float) -> float:
        return size * value * scale

    # Brass awning: a solid band with a scalloped lower edge.
    top = size / 2 - s(0.26)
    width = s(0.56)
    height = s(0.13)
    left = cx - width / 2
    right = cx + width / 2
    draw.rectangle((left, top, right, top + height), fill=BRASS)
    teeth = 5
    tooth_w = width / teeth
    for index in range(teeth):
        x0 = left + index * tooth_w
        draw.pieslice(
            (x0, top + height - tooth_w / 2, x0 + tooth_w, top + height + tooth_w / 2),
            start=0,
            end=180,
            fill=BRASS,
        )

    # White shop body under the awning, with an ink doorway.
    body_top = top + height + s(0.035)
    body_bottom = top + s(0.40)
    body_left = cx - s(0.215)
    body_right = cx + s(0.215)
    radius = s(0.03)
    draw.rounded_rectangle(
        (body_left, body_top, body_right, body_bottom),
        radius=radius,
        fill=WHITE,
    )
    door_w = s(0.11)
    door_top = body_bottom - s(0.135)
    draw.rounded_rectangle(
        (cx - door_w / 2, door_top, cx + door_w / 2, body_bottom - s(0.005)),
        radius=s(0.012),
        fill=INK,
    )
    # Brass door handle.
    handle = s(0.014)
    draw.ellipse(
        (cx + door_w * 0.18 - handle, door_top + s(0.075) - handle,
         cx + door_w * 0.18 + handle, door_top + s(0.075) + handle),
        fill=BRASS,
    )
    return img


def badge(size: int = 72) -> Image.Image:
    """Monochrome notification badge: white silhouette on transparent.

    Android tints the badge, so it must be a single-colour silhouette; the
    doorway is punched through to keep the shop shape readable at 24 dp.
    """
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    cx = size / 2

    def s(value: float) -> float:
        return size * value

    top = size / 2 - s(0.26)
    width = s(0.56)
    height = s(0.13)
    left = cx - width / 2
    right = cx + width / 2
    draw.rectangle((left, top, right, top + height), fill=WHITE)
    teeth = 5
    tooth_w = width / teeth
    for index in range(teeth):
        x0 = left + index * tooth_w
        draw.pieslice(
            (x0, top + height - tooth_w / 2, x0 + tooth_w, top + height + tooth_w / 2),
            start=0,
            end=180,
            fill=WHITE,
        )

    body_top = top + height + s(0.035)
    body_bottom = top + s(0.40)
    draw.rounded_rectangle(
        (cx - s(0.215), body_top, cx + s(0.215), body_bottom),
        radius=s(0.03),
        fill=WHITE,
    )
    door_w = s(0.11)
    door_top = body_bottom - s(0.135)
    draw.rounded_rectangle(
        (cx - door_w / 2, door_top, cx + door_w / 2, body_bottom - s(0.005)),
        radius=s(0.012),
        fill=(0, 0, 0, 0),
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
    badge().save(OUT / "badge-72.png")

    print("wrote", OUT)
    for path in sorted(OUT.glob("*.png")):
        print(path.name, path.stat().st_size)


if __name__ == "__main__":
    main()
