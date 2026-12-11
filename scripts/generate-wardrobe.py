# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow>=12.1,<14"]
# ///
"""Generate the offline wardrobe PNGs from the two built-in mascot sprites.

Run with `uv run scripts/generate-wardrobe.py`. Pass --preview PATH to also
write a nearest-neighbor contact sheet for visual QA.
"""

import argparse
import base64
import colorsys
import io
import re
from pathlib import Path

from PIL import Image, ImageColor, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
CLAUDE_COLORS = {
    "original": "#cc7658",
    "rose": "#d5839e",
    "mint": "#73bca4",
    "violet": "#a890d8",
}
CODEX_HUES = {"rose": (343, 0.66), "mint": (157, 0.65), "violet": (266, 0.76)}
GARMENT_COLORS = {
    "hoodie": ("#153935", "#22605a", "#367e73", "#5ba99b", "#bbddd3"),
    "jacket": ("#4e2b30", "#78434a", "#a35b57", "#cd8670", "#f5cc96"),
}


def read_sprite(kind):
    source = (ROOT / "client/mascot-sprites.ts").read_text(encoding="utf-8")
    block = re.search(rf"\b{kind}:\s*\{{(.*?)\n\s*\}},", source, re.S)[1]
    encoded = "".join(re.findall(r'"([\w+/=]+)"', block))
    return Image.open(io.BytesIO(base64.b64decode(encoded))).convert("RGBA")


def claude_back(front):
    body = Image.new("RGBA", front.size)
    alpha = front.getchannel("A")
    for y in range(front.height):
        for x in range(front.width):
            if not alpha.getpixel((x, y)):
                continue
            color = "#cc7658"
            if y >= 22 or (y >= 13 and not alpha.getpixel((x, y + 1))):
                color = "#a95942"
            if 8 <= y <= 20 and abs(x - 23) <= 1:
                color = "#b96449"
            if (x, y) in {(22, 9), (22, 12), (22, 15), (22, 18), (23, 20)}:
                color = "#de8d6c"
            if 8 <= x <= 35 and y == 1:
                color = "#de8d6c"
            if y >= 28 or (y >= 24 and x in (8, 9, 38, 39)):
                color = "#914c3a"
            body.putpixel((x, y), (*ImageColor.getrgb(color), 255))
    return body


def codex_back(front):
    body = front.copy()
    alpha = front.getchannel("A")
    for y in range(10, 31):
        bounds = alpha.crop((0, y, front.width, y + 1)).point(lambda p: 255 if p >= 128 else 0).getbbox()
        left, _, right, _ = bounds
        for x in range(left + 2, right - 2):
            red, green, blue, opacity = front.getpixel((x, y))
            if opacity < 24:
                continue
            # Blend a shaded cloth panel into the hood's original outer volume.
            distance_from_light = abs(x - 14) * 0.71 + (y - 10) * 0.88
            shade = round(distance_from_light / 3) * 3
            cloth = (72 - shade, 141 - shade * 2, 245 - shade * 2)
            blend = min(x - left - 1, right - x - 2, y - 9, 31 - y, 3) / 3
            pixel = tuple(round(c * blend + original * (1 - blend)) for c, original in zip(cloth, (red, green, blue)))
            body.putpixel((x, y), (*pixel, opacity))

    # Off-center highlight and stitched seam follow the rounded back of the hood.
    draw = ImageDraw.Draw(body, "RGBA")
    draw.line([(17, 4), (18, 8), (19, 13), (19, 20), (20, 26), (21, 29)], fill="#2759b7", width=2)
    draw.line([(16, 5), (17, 8), (18, 13), (18, 20), (19, 25), (20, 28)], fill="#548de9")
    draw.line([(10, 27), (15, 29), (24, 29), (29, 26)], fill="#3464ba")
    # Repaint the terminal glyph using the character's existing torso shading.
    for y in range(33, 40):
        for x in range(15, 25):
            _, _, _, opacity = front.getpixel((x, y))
            shade = abs(x - 17) + (y - 33) * 2
            body.putpixel((x, y), (45 - shade, 113 - shade * 2, 230 - shade * 2, opacity))
    draw.line([(19, 33), (19, 39)], fill="#2456b6")
    draw.line([(15, 39), (24, 39)], fill="#265dc6")
    body.putalpha(alpha)
    return body


def recolor(sprite, kind, skin, back):
    if skin == "original":
        return sprite
    result = sprite.copy()
    if kind == "claude":
        base = ImageColor.getrgb(CLAUDE_COLORS["original"])
        target = ImageColor.getrgb(CLAUDE_COLORS[skin])
        delta = tuple(after - before for before, after in zip(base, target))
        for index, (red, green, blue, alpha) in enumerate(sprite.get_flattened_data()):
            if not alpha or (red, green, blue) == (10, 6, 6):
                continue
            color = tuple(max(0, min(255, value + shift)) for value, shift in zip((red, green, blue), delta))
            result.putpixel((index % sprite.width, index // sprite.width), (*color, alpha))
        return result

    hue, saturation_factor = CODEX_HUES[skin]
    for index, (red, green, blue, alpha) in enumerate(sprite.get_flattened_data()):
        x, y = index % sprite.width, index // sprite.width
        # Keep the dark visor and cyan terminal symbols of the forward sprite.
        visor = 10 <= x <= 29 and 14 <= y <= 27 and red < 32 and green < 52
        terminal = green > 155 and green * 100 >= blue * 86
        if not alpha or (not back and (visor or terminal)):
            continue
        original_hue, saturation, value = colorsys.rgb_to_hsv(red / 255, green / 255, blue / 255)
        color = colorsys.hsv_to_rgb((hue / 360 + original_hue - 220 / 360) % 1, saturation * saturation_factor, value)
        result.putpixel((x, y), (*(round(channel * 255) for channel in color), alpha))
    return result


def clothing(sprite, kind, name, back):
    result = Image.new("RGBA", sprite.size)
    draw = ImageDraw.Draw(result)
    claude = kind == "claude"
    edge, shade, cloth, light, detail = GARMENT_COLORS[name]
    if claude:
        draw.polygon([(1, 11), (17, 11), (20, 13), (27, 13), (30, 11), (46, 11), (42, 18), (38, 19), (38, 24), (9, 24), (9, 19), (5, 18)], fill=cloth, outline=edge)
        draw.line([(4, 15), (8, 15), (10, 18), (10, 22)], fill=shade)
        draw.line([(43, 15), (39, 15), (37, 18), (37, 22)], fill=shade)
        draw.line([(11, 23), (36, 23)], fill=shade)
        if name == "hoodie" and back:
            draw.polygon([(16, 11), (31, 11), (29, 15), (26, 17), (21, 17), (18, 15)], fill=shade, outline=edge)
            draw.line([(18, 12), (29, 12)], fill=light)
        elif name == "hoodie":
            draw.line([(19, 12), (22, 14), (25, 14), (28, 12)], fill=edge)
            draw.line([(21, 15), (21, 17)], fill=detail)
            draw.line([(26, 15), (26, 18)], fill=detail)
            draw.polygon([(19, 19), (28, 19), (31, 22), (16, 22)], fill=shade, outline=light)
        elif back:
            draw.line([(11, 14), (15, 16), (32, 16), (36, 14)], fill=light)
            draw.line([(23, 17), (23, 22)], fill=shade)
        else:
            draw.polygon([(17, 11), (22, 13), (20, 15)], fill=detail)
            draw.polygon([(30, 11), (25, 13), (27, 15)], fill=detail)
            draw.line([(23, 14), (23, 23)], fill=edge)
            draw.line([(24, 15), (24, 17)], fill=detail)
            draw.line([(14, 19), (18, 18)], fill=light)
            draw.line([(29, 18), (33, 19)], fill=light)
    else:
        draw.polygon([(9, 35), (14, 32), (25, 32), (30, 35), (31, 39), (26, 40), (25, 41), (14, 41), (13, 40), (8, 39)], fill=cloth, outline=edge)
        draw.line([(12, 35), (12, 39)], fill=shade)
        draw.line([(27, 35), (27, 39)], fill=shade)
        draw.line([(14, 40), (25, 40)], fill=shade)
        if name == "hoodie" and back:
            draw.polygon([(15, 32), (24, 32), (23, 35), (20, 37), (17, 35)], fill=shade, outline=edge)
            draw.line([(17, 33), (22, 33)], fill=light)
        elif name == "hoodie":
            draw.line([(16, 32), (18, 34), (21, 34), (23, 32)], fill=edge)
            draw.line([(17, 35), (17, 36)], fill=detail)
            draw.line([(22, 35), (22, 36)], fill=detail)
            draw.line([(16, 38), (23, 38)], fill=light)
            draw.line([(17, 39), (22, 39)], fill=shade)
        elif back:
            draw.line([(14, 34), (17, 36), (22, 36), (25, 34)], fill=light)
            draw.line([(19, 37), (19, 39)], fill=shade)
        else:
            draw.line([(15, 33), (17, 35)], fill=detail, width=2)
            draw.line([(24, 33), (22, 35)], fill=detail, width=2)
            draw.line([(19, 34), (19, 40)], fill=edge)
            draw.point((20, 36), fill=detail)
            draw.line([(14, 38), (16, 38)], fill=light)
            draw.line([(23, 38), (25, 38)], fill=light)

    # Keep exposed hands, boots, and transparent outline pixels of the base sprite.
    for index, (_, _, _, alpha) in enumerate(sprite.get_flattened_data()):
        if alpha < 160:
            result.putpixel((index % sprite.width, index // sprite.width), (0, 0, 0, 0))
    return result


def hat(sprite, kind, name, back):
    result = Image.new("RGBA", sprite.size)
    draw = ImageDraw.Draw(result)
    center = 23 if kind == "claude" else 19
    wide = 2 if kind == "claude" else 0

    def shape(points, fill, outline=None):
        draw.polygon([(x + center, y) for x, y in points], fill=fill, outline=outline)

    def line(points, fill, width=1):
        draw.line([(x + center, y) for x, y in points], fill=fill, width=width)

    if name == "cap":
        shape([(-11-wide, 9), (-10-wide, 5), (-6-wide, 2), (-2, 1), (4, 1), (8+wide, 3), (11+wide, 6), (12+wide, 9), (9, 11), (-9, 11)], "#bb5b70", "#512c43")
        line([(-7-wide, 4), (-3, 3), (2, 3)], "#e9919b")
        if back:
            line([(1, 2), (3, 6), (3, 8)], "#8e405e")
            line([(-7, 9), (-4, 7), (5, 7), (8, 9)], "#6c354e")
            line([(-6, 10), (6, 10)], "#f0adac")
            line([(3, 9), (3, 10)], "#fff0cc")
        else:
            shape([(-5, 9), (4, 8), (13+wide, 9), (15+wide, 10), (12+wide, 11), (-4, 11)], "#67354f", "#512c43")
            line([(0, 9), (11+wide, 9)], "#da8896")
            shape([(-3, 5), (-1, 4), (1, 5), (-1, 7)], "#fff0cc")
    elif name == "beanie":
        bottom = 11 if kind == "claude" else 12
        shape([(-11-wide, 10), (-9-wide, 6), (-6-wide, 4), (-3, 3), (4, 3), (7+wide, 4), (10+wide, 7), (11+wide, 10), (10+wide, bottom), (-10-wide, bottom)], "#725b9b", "#3b2d5e")
        shape([(-3, 3), (-2, 0), (2, 0), (4, 2), (2, 4), (-2, 4)], "#b4a4db", "#544479")
        for stripe in (-7-wide, -3, 2, 6+wide):
            line([(stripe, 5), (stripe - 1, 8)], "#a894cc")
        line([(-10-wide, 9), (10+wide, 9)], "#4c3a75")
        line([(-10-wide, 10), (10+wide, 10)], "#a893d0")
        if kind == "codex":
            line([(-9-wide, 11), (9+wide, 11)], "#8b74b3")
        if back:
            line([(1, 5), (1, 8)], "#4b3b74")
        else:
            line([(5, 10), (7, 10)], "#f5dfce")
    else:
        shape([(-10-wide, 3), (-8-wide, 3), (-5, 7), (0, 1), (5, 7), (8+wide, 3), (10+wide, 3), (8+wide, 11), (-8-wide, 11)], "#eeb842", "#744332")
        line([(-8-wide, 9), (8+wide, 9)], "#ffdd7b")
        line([(-7-wide, 10), (7+wide, 10)], "#bd772e")
        if back:
            line([(-5, 8), (-1, 8), (0, 6), (1, 8), (5, 8)], "#cf842e")
        else:
            shape([(-2, 7), (0, 5), (2, 7), (0, 9)], "#c55468", "#93454f")
            line([(0, 6), (0, 7)], "#ffd3a0")
    return result


def png_data(image):
    encoded = io.BytesIO()
    image.save(encoded, format="PNG", optimize=True)
    return base64.b64encode(encoded.getvalue()).decode("ascii")


PRELUDE = '''// Generated by scripts/generate-wardrobe.py. PNGs are bundled for offline rendering.
import { mascotSprites } from "./mascot-sprites";

type MascotKind = keyof typeof mascotSprites;
type Skin = "original" | "rose" | "mint" | "violet";
type Clothes = "none" | "hoodie" | "jacket";
type Hat = "none" | "cap" | "beanie" | "crown";
type Sprite = { width: number; height: number; uri: string };

// Hats share the sprite canvas. Shift the layer up eight pixels as a whole.
export const wardrobeHatOffset = -8;

export function getWardrobeSprite(kind: MascotKind, skin: Skin, back: boolean): Sprite {
  if (back) return sprite(kind, rear[kind][skin]);
  if (skin === "original") return mascotSprites[kind];
  return sprite(kind, front[kind][skin]);
}

export function getWardrobeClothing(kind: MascotKind, clothes: Clothes, back: boolean): Sprite | undefined {
  if (clothes === "none") return undefined;
  return sprite(kind, clothing[kind][clothes][back ? "back" : "front"]);
}

export function getWardrobeHat(kind: MascotKind, hat: Hat, back: boolean): Sprite | undefined {
  if (hat === "none") return undefined;
  return sprite(kind, hats[kind][hat][back ? "back" : "front"]);
}

function sprite(kind: MascotKind, png: string): Sprite {
  const { width, height } = mascotSprites[kind];
  return { width, height, uri: `data:image/png;base64,${png}` };
}
'''


def type_script(name, table):
    def object_lines(branch, indent):
        for key, value in branch.items():
            if isinstance(value, dict):
                yield f"{indent}{key}: {{"
                yield from object_lines(value, indent + "  ")
                yield f"{indent}}},"
            else:
                encoded = png_data(value)
                chunks = [encoded[i:i + 100] for i in range(0, len(encoded), 100)]
                yield f"{indent}{key}:"
                yield (" +\n").join(f'{indent}  "{chunk}"' for chunk in chunks) + ","

    return "\n".join([f"const {name} = {{", *object_lines(table, "  "), "} as const;", ""])


def preview(path, fronts, tables):
    front, rear, clothing, hats = (tables[key] for key in ("front", "rear", "clothing", "hats"))
    sheet = Image.new("RGB", (7 * 60 * 3, 4 * 64 * 3), "#1a1823")
    label = ImageDraw.Draw(sheet)
    for mascot_index, (kind, original) in enumerate(fronts.items()):
        for turn, facing in enumerate(("front", "back")):
            base = original if turn == 0 else rear[kind]["original"]
            variants = [("Original", base)] + [(name.title(), (front if turn == 0 else rear)[kind][name]) for name in CODEX_HUES]
            for name, wardrobe, cap in (("Hoodie / Cap", "hoodie", "cap"), ("Jacket / Beanie", "jacket", "beanie"), ("Crown", None, "crown")):
                dressed = Image.new("RGBA", (base.width, base.height + 8))
                dressed.alpha_composite(base, (0, 8))
                if wardrobe:
                    dressed.alpha_composite(clothing[kind][wardrobe][facing], (0, 8))
                dressed.alpha_composite(hats[kind][cap][facing])
                variants.append((name, dressed))

            for column, (name, sprite) in enumerate(variants):
                x = (column * 60 + (60 - sprite.width) // 2) * 3
                y = ((mascot_index * 2 + turn) * 64 + 55 - sprite.height) * 3
                zoomed = sprite.resize((sprite.width * 3, sprite.height * 3), Image.Resampling.NEAREST)
                sheet.paste(zoomed, (x, y), zoomed)
                label.text((column * 180 + 10, y + zoomed.height + 5), f"{kind.title()} {facing} | {name}", fill="#ddd6fa")
    sheet.save(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preview", type=Path)
    arguments = parser.parse_args()

    fronts = {kind: read_sprite(kind) for kind in ("claude", "codex")}
    backs = {"claude": claude_back(fronts["claude"]), "codex": codex_back(fronts["codex"])}
    tables = {
        "front": {
            kind: {skin: recolor(image, kind, skin, False) for skin in CODEX_HUES}
            for kind, image in fronts.items()
        },
        "rear": {
            kind: {skin: recolor(image, kind, skin, True) for skin in CLAUDE_COLORS}
            for kind, image in backs.items()
        },
        "clothing": {
            kind: {
                name: {"front": clothing(image, kind, name, False), "back": clothing(image, kind, name, True)}
                for name in GARMENT_COLORS
            }
            for kind, image in fronts.items()
        },
        "hats": {
            kind: {
                name: {"front": hat(image, kind, name, False), "back": hat(image, kind, name, True)}
                for name in ("cap", "beanie", "crown")
            }
            for kind, image in fronts.items()
        },
    }
    (ROOT / "client/wardrobe-art.ts").write_text(PRELUDE + "\n" + "\n".join(type_script(name, table) for name, table in tables.items()), encoding="utf-8")
    if arguments.preview:
        preview(arguments.preview, fronts, tables)


if __name__ == "__main__":
    main()
