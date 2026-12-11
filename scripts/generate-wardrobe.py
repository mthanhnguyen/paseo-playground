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

from PIL import Image, ImageChops, ImageColor, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
CLAUDE_COLORS = {
    "original": "#cc7658",
    "rose": "#d5839e",
    "mint": "#73bca4",
    "violet": "#a890d8",
    "sunset": "#efae5a",
    "ocean": "#599fd0",
    "slate": "#7c899f",
}
CODEX_HUES = {
    "rose": (343, 0.66), "mint": (157, 0.65), "violet": (266, 0.76),
    "sunset": (37, 0.84), "ocean": (201, 0.82), "slate": (217, 0.26),
}
GARMENT_COLORS = {
    "hoodie": ("#153935", "#22605a", "#367e73", "#5ba99b", "#bbddd3"),
    "jacket": ("#4e2b30", "#78434a", "#a35b57", "#cd8670", "#f5cc96"),
    "raincoat": ("#744423", "#ae691f", "#e2a631", "#ffd15b", "#fff0ab"),
    "space": ("#3f5279", "#8ea9d1", "#d9e5fa", "#f4f7ff", "#197eaa"),
    "tux": ("#1e192b", "#28243c", "#343049", "#74678b", "#f3e3d8"),
}
HATS = ("cap", "beanie", "crown", "bucket", "helmet", "wizard")
SHAPES = ("classic", "round", "robot")
FACINGS = ("front", "back")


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


def claude_shape(front, shape, back):
    body = Image.new("RGBA", front.size)
    draw = ImageDraw.Draw(body)
    if shape == "round":
        draw.polygon([
            (14, 0), (32, 0), (37, 2), (40, 5), (42, 9), (45, 10), (46, 13),
            (44, 16), (41, 17), (38, 21), (35, 22), (12, 22), (9, 21),
            (6, 17), (3, 16), (1, 13), (2, 10), (5, 9), (7, 5), (10, 2),
        ], fill="#cc7658", outline="#a95942")
        draw.line([(9, 4), (13, 2), (32, 2), (37, 4)], fill="#de8d6c")
        draw.line([(9, 20), (15, 22), (32, 22), (38, 20)], fill="#b96449")
        for left in (11, 29):
            draw.polygon([(left, 22), (left + 7, 22), (left + 8, 28), (left + 6, 31),
                          (left, 31), (left - 2, 28)], fill="#b96449", outline="#914c3a")
            draw.line([(left, 29), (left + 6, 29)], fill="#de8d6c")
        if back:
            draw.line([(20, 7), (19, 11), (21, 15), (25, 16), (28, 13)], fill="#b96449", width=2)
    else:
        draw.polygon([
            (6, 3), (9, 0), (38, 0), (41, 3), (41, 10), (46, 10), (47, 12),
            (47, 17), (43, 17), (41, 15), (38, 15), (38, 22), (9, 22),
            (9, 15), (6, 15), (4, 17), (0, 17), (0, 12), (1, 10), (6, 10),
        ], fill="#a95942", outline="#914c3a")
        draw.rectangle((8, 3, 39, 9), fill="#cc7658")
        draw.line([(10, 1), (37, 1)], fill="#de8d6c")
        draw.rectangle((10, 11, 37, 20), fill="#cc7658", outline="#de8d6c")
        for x in (2, 45):
            draw.line([(x, 12), (x, 15)], fill="#de8d6c")
        for left in (10, 31):
            draw.rectangle((left + 2, 22, left + 6, 28), fill="#a95942", outline="#914c3a")
            draw.rectangle((left, 28, left + 8, 31), fill="#b96449", outline="#914c3a")
            draw.line([(left + 2, 29), (left + 6, 29)], fill="#de8d6c")
        if back:
            for y in (5, 7, 9, 14, 17):
                draw.line([(18, y), (29, y)], fill="#914c3a")
        else:
            draw.line([(17, 17), (19, 17), (21, 14), (24, 18), (26, 16), (30, 16)], fill="#914c3a")
    if not back:
        # Blink frames use the original eye coordinates and the central body color.
        for left, right in ((12, 17), (31, 35)):
            box = (left, 4, right, 10)
            body.paste(front.crop(box), box)
    return body


def codex_shape(source, shape, back):
    body = Image.new("RGBA", source.size)
    draw = ImageDraw.Draw(body)
    edge, shade, shell, light = "#173f93", "#245ec6", "#397be3", "#76aaff"
    if shape == "round":
        draw.polygon([
            (15, 0), (23, 0), (29, 2), (34, 7), (37, 12), (38, 20), (36, 25),
            (32, 29), (27, 31), (11, 31), (6, 29), (2, 25), (0, 20), (1, 12),
            (4, 7), (9, 2),
        ], fill=shade, outline=edge)
        draw.polygon([(15, 2), (24, 2), (30, 5), (34, 10), (36, 18), (33, 24),
                      (27, 29), (10, 28), (4, 23), (2, 17), (5, 9), (9, 5)], fill=shell)
        draw.line([(4, 13), (6, 8), (10, 5), (15, 3), (22, 3)], fill=light, width=2)
        draw.line([(9, 28), (13, 29), (25, 29), (29, 27)], fill=light)
        if back:
            draw.line([(20, 3), (23, 8), (25, 15), (25, 21), (22, 27)], fill=edge, width=2)
            draw.line([(19, 4), (22, 10), (23, 15), (23, 21), (21, 26)], fill=light)
        else:
            draw.rounded_rectangle((6, 10, 32, 28), radius=6, fill=shade, outline=light, width=2)
    else:
        draw.line([(19, 1), (19, 7)], fill=edge, width=2)
        draw.rectangle((17, 0, 20, 2), fill=light, outline=shell)
        draw.polygon([(2, 10), (8, 5), (12, 3), (26, 3), (30, 5), (36, 10), (36, 26), (30, 31),
                      (8, 31), (2, 26)], fill=shell, outline=edge)
        draw.rectangle((0, 13, 4, 24), fill=shade, outline=edge)
        draw.rectangle((34, 13, 38, 24), fill=shade, outline=edge)
        draw.line([(1, 15), (1, 22)], fill=light)
        draw.line([(35, 15), (35, 22)], fill=light)
        draw.line([(5, 10), (9, 7), (29, 7), (32, 10)], fill=light, width=2)
        draw.line([(7, 27), (10, 30), (28, 30), (32, 27)], fill=shade, width=2)
        if back:
            draw.rounded_rectangle((8, 12, 30, 25), radius=2, fill=shade, outline=edge)
            for y in (15, 18, 21):
                draw.line([(12, y), (26, y)], fill=light)
                draw.line([(12, y + 1), (26, y + 1)], fill=edge)
        else:
            draw.rounded_rectangle((6, 11, 32, 29), radius=3, fill=shade, outline=light)
    if not back:
        face = (8, 12, 31, 28)
        visor = source.crop(face)
        visor.putalpha(255)
        mask = Image.new("L", visor.size)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, mask.width - 1, mask.height - 1), radius=4, fill=255)
        body.paste(visor, face, mask)
    # The torso is the fixed layer of the Codex pose rig, with a separately moving hood.
    torso = (0, 32, source.width, source.height)
    body.paste(source.crop(torso), torso)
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
        if skin == "slate":
            value *= 0.83
        color = colorsys.hsv_to_rgb((hue / 360 + original_hue - 220 / 360) % 1, saturation * saturation_factor, value)
        result.putpixel((x, y), (*(round(channel * 255) for channel in color), alpha))
    return result


def garment_mask(sprite, kind):
    coverage = Image.new("L", sprite.size)
    draw = ImageDraw.Draw(coverage)
    if kind == "claude":
        draw.rectangle((4, 10, 43, 22), fill=255)
    else:
        draw.rectangle((8, 32, 31, 38), fill=255)
        draw.rectangle((13, 39, 26, 41), fill=255)
    alpha = sprite.getchannel("A").point(lambda opacity: opacity if opacity >= 24 else 0)
    return ImageChops.darker(coverage, alpha)


def clothing(sprite, kind, name, back):
    claude = kind == "claude"
    edge, shade, cloth, light, detail = GARMENT_COLORS[name]
    mask = garment_mask(sprite, kind)
    result = Image.new("RGBA", sprite.size, edge)
    interior = mask.point(lambda opacity: 255 if opacity >= 128 else 0).filter(ImageFilter.MinFilter(3))
    result.paste(cloth, mask=interior)
    draw = ImageDraw.Draw(result)

    if claude:
        draw.line([(5, 12), (10, 12), (12, 16), (12, 20)], fill=shade)
        draw.line([(42, 12), (37, 12), (35, 16), (35, 20)], fill=shade)
        draw.line([(10, 21), (37, 21)], fill=shade)
    else:
        draw.line([(12, 35), (12, 38)], fill=shade)
        draw.line([(27, 35), (27, 38)], fill=shade)
        draw.line([(14, 40), (25, 40)], fill=shade)

    # Work in a shared collar-to-hem coordinate system for the two body sizes.
    center, top = (23, 10) if claude else (19, 32)

    def xy(x, y):
        return center + (x if claude else round(x * 0.72)), top + (y if claude else round(y * 0.71))

    def line(points, fill, width=1):
        draw.line([xy(x, y) for x, y in points], fill=fill, width=width)

    def panel(points, fill, outline=None):
        draw.polygon([xy(x, y) for x, y in points], fill=fill, outline=outline)

    if name == "hoodie" and back:
        panel([(-8, 0), (8, 0), (6, 4), (2, 7), (-2, 7), (-6, 4)], shade, edge)
        line([(-6, 1), (6, 1)], light)
    elif name == "hoodie":
        line([(-5, 1), (-2, 3), (3, 3), (6, 1)], edge)
        line([(-3, 4), (-3, 7)], detail)
        line([(4, 4), (4, 7)], detail)
        panel([(-5, 8), (6, 8), (8, 11), (-7, 11)], shade, light)
    elif name == "jacket" and back:
        line([(-12, 3), (-8, 5), (9, 5), (13, 3)], light)
        line([(0, 6), (0, 11)], shade)
    elif name == "jacket":
        panel([(-7, 1), (-1, 3), (-4, 5)], detail)
        panel([(8, 1), (2, 3), (5, 5)], detail)
        line([(0, 4), (0, 12)], edge)
        line([(1, 5), (1, 7)], detail)
        line([(-9, 9), (-5, 8)], light)
        line([(6, 8), (10, 9)], light)
    elif name == "raincoat":
        line([(-13, 5), (-8, 6), (9, 6), (14, 5)], light)
        if back:
            panel([(-7, 0), (8, 0), (6, 3), (1, 5), (-5, 3)], shade, edge)
            line([(-5, 2), (6, 2)], light)
        else:
            line([(-3, 1), (-2, 4), (-2, 12)], shade, width=2)
            for y in (3, 6, 9):
                draw.point(xy(-1, y), fill=detail)
            line([(5, 8), (9, 8), (9, 10)], edge)
    elif name == "space":
        line([(-14, 5), (-7, 5)], detail, width=2)
        line([(8, 5), (15, 5)], detail, width=2)
        panel([(-6, 2), (7, 2), (7, 9), (5, 10), (-4, 10), (-6, 9)], shade, edge)
        if back:
            line([(-3, 4), (-3, 8)], light, width=2)
            line([(3, 4), (3, 8)], light, width=2)
            line([(-4, 9), (5, 9)], detail)
        else:
            line([(-3, 4), (4, 4)], light, width=2)
            line([(-3, 7), (1, 7)], detail)
            draw.point(xy(4, 7), fill="#f7886f")
    elif back:
        line([(-12, 4), (-7, 5), (8, 5), (13, 4)], light)
        line([(0, 6), (0, 10)], light)
        line([(-2, 11), (0, 10), (2, 11)], edge)
    else:
        panel([(-7, 1), (8, 1), (1, 9), (-1, 9)], detail)
        line([(-8, 1), (-6, 5), (-2, 9), (0, 11)], light)
        line([(9, 1), (7, 5), (3, 9), (0, 11)], light)
        panel([(-4, 2), (0, 3), (4, 2), (4, 5), (0, 4), (-4, 5)], "#b64864", "#7b3651")
        draw.point(xy(0, 3), fill="#ef8490")

    # The alpha of the actual form defines the sleeve edges and hem.
    result.putalpha(mask)
    result.paste((0, 0, 0, 0), mask=mask.point(lambda opacity: 0 if opacity else 255))
    return result


def hat(sprite, kind, name, back):
    result = Image.new("RGBA", sprite.size)
    draw = ImageDraw.Draw(result)
    center = 23 if kind == "claude" else 19
    wide = 2 if kind == "claude" else 0

    def panel(points, fill, outline=None):
        draw.polygon([(x + center, y) for x, y in points], fill=fill, outline=outline)

    def line(points, fill, width=1):
        draw.line([(x + center, y) for x, y in points], fill=fill, width=width)

    if name == "cap":
        panel([(-11-wide, 9), (-10-wide, 5), (-6-wide, 2), (-2, 1), (4, 1), (8+wide, 3), (11+wide, 6), (12+wide, 9), (9, 11), (-9, 11)], "#bb5b70", "#512c43")
        line([(-7-wide, 4), (-3, 3), (2, 3)], "#e9919b")
        if back:
            line([(1, 2), (3, 6), (3, 8)], "#8e405e")
            line([(-7, 9), (-4, 7), (5, 7), (8, 9)], "#6c354e")
            line([(-6, 10), (6, 10)], "#f0adac")
            line([(3, 9), (3, 10)], "#fff0cc")
        else:
            panel([(-5, 9), (4, 8), (13+wide, 9), (15+wide, 10), (12+wide, 11), (-4, 11)], "#67354f", "#512c43")
            line([(0, 9), (11+wide, 9)], "#da8896")
            panel([(-3, 5), (-1, 4), (1, 5), (-1, 7)], "#fff0cc")
    elif name == "beanie":
        bottom = 11 if kind == "claude" else 12
        panel([(-11-wide, 10), (-9-wide, 6), (-6-wide, 4), (-3, 3), (4, 3), (7+wide, 4), (10+wide, 7), (11+wide, 10), (10+wide, bottom), (-10-wide, bottom)], "#725b9b", "#3b2d5e")
        panel([(-3, 3), (-2, 0), (2, 0), (4, 2), (2, 4), (-2, 4)], "#b4a4db", "#544479")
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
    elif name == "crown":
        panel([(-10-wide, 3), (-8-wide, 3), (-5, 7), (0, 1), (5, 7), (8+wide, 3), (10+wide, 3), (8+wide, 11), (-8-wide, 11)], "#eeb842", "#744332")
        line([(-8-wide, 9), (8+wide, 9)], "#ffdd7b")
        line([(-7-wide, 10), (7+wide, 10)], "#bd772e")
        if back:
            line([(-5, 8), (-1, 8), (0, 6), (1, 8), (5, 8)], "#cf842e")
        else:
            panel([(-2, 7), (0, 5), (2, 7), (0, 9)], "#c55468", "#93454f")
            line([(0, 6), (0, 7)], "#ffd3a0")
    elif name == "bucket":
        panel([(-10-wide, 2), (-7-wide, 1), (7+wide, 1), (10+wide, 2), (12+wide, 7),
               (16+wide, 9), (15+wide, 11), (-15-wide, 11), (-16-wide, 9), (-12-wide, 7)],
              "#6ca36f", "#294a3c")
        line([(-7-wide, 2), (6+wide, 2)], "#a4ca8b")
        line([(-11-wide, 6), (11+wide, 6)], "#426b46", width=2)
        line([(-14-wide, 9), (14+wide, 9)], "#a4ca8b")
        if back:
            line([(0, 3), (0, 5)], "#426b46")
        else:
            line([(-2, 5), (2, 5)], "#e5d69a", width=2)
    elif name == "helmet":
        panel([(-13-wide, 6), (-10-wide, 2), (-5, 0), (5, 0), (10+wide, 2), (13+wide, 6),
               (13+wide, 10), (10+wide, 11), (-10-wide, 11), (-13-wide, 10)],
              "#c9e0f2", "#3f5279")
        line([(-7, 2), (6, 2)], "#f2fbff")
        if back:
            line([(-8-wide, 7), (-5, 9), (5, 9), (8+wide, 7)], "#7d96b3", width=2)
            line([(-3, 6), (3, 6)], "#ea8474", width=2)
        else:
            panel([(-10-wide, 7), (-7-wide, 5), (7+wide, 5), (10+wide, 7),
                   (8+wide, 10), (-8-wide, 10)], "#193e62", "#162844")
            line([(-7-wide, 7), (-2, 7), (0, 8)], "#72d5e4")
    else:
        panel([(-16-wide, 10), (-11-wide, 8), (-7, 7), (-5, 3), (-2, 0), (2, 0),
               (7, 3), (4, 3), (8, 7), (12+wide, 8), (16+wide, 10), (14+wide, 11),
               (-14-wide, 11)], "#754db1", "#38255d")
        line([(-6, 7), (7, 7)], "#4d367e", width=2)
        line([(-11-wide, 9), (12+wide, 9)], "#a281d7")
        if back:
            line([(1, 3), (2, 4), (3, 6)], "#a281d7")
        else:
            line([(-1, 3), (-2, 4), (-1, 5), (1, 5)], "#ffe59b")
    return result


def png_data(image):
    encoded = io.BytesIO()
    image.save(encoded, format="PNG", optimize=True)
    return base64.b64encode(encoded.getvalue()).decode("ascii")


PRELUDE = '''// Generated by scripts/generate-wardrobe.py. PNGs are bundled for offline rendering.
import { mascotSprites } from "./mascot-sprites";

type MascotKind = keyof typeof mascotSprites;
type Skin = "original" | "rose" | "mint" | "violet" | "sunset" | "ocean" | "slate";
type Clothes = "none" | "hoodie" | "jacket" | "raincoat" | "space" | "tux";
type Hat = "none" | "cap" | "beanie" | "crown" | "bucket" | "helmet" | "wizard";
type Shape = "classic" | "round" | "robot";
type Sprite = { width: number; height: number; uri: string };

// Hats share the sprite canvas. Shift the layer up eight pixels as a whole.
export const wardrobeHatOffset = -8;

export function getWardrobeSprite(kind: MascotKind, skin: Skin, back: boolean, shape: Shape = "classic"): Sprite {
  if (shape !== "classic") return sprite(kind, bodies[kind][shape][back ? "back" : "front"][skin]);
  if (back) return sprite(kind, rear[kind][skin]);
  if (skin === "original") return mascotSprites[kind];
  return sprite(kind, front[kind][skin]);
}

export function getWardrobeClothing(kind: MascotKind, clothes: Clothes, back: boolean, shape: Shape = "classic"): Sprite | undefined {
  if (clothes === "none") return undefined;
  const fitted = kind === "claude" ? clothing.claude[shape] : clothing.codex;
  return sprite(kind, fitted[clothes][back ? "back" : "front"]);
}

// Every shape shares the same hat anchors for its mascot.
export function getWardrobeHat(kind: MascotKind, hat: Hat, back: boolean, _shape: Shape = "classic"): Sprite | undefined {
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


def preview(path, body_forms, tables):
    outfits, hats = tables["clothing"], tables["hats"]
    columns = len(CLAUDE_COLORS) + len(HATS)
    rows = len(body_forms) * len(SHAPES) * len(FACINGS)
    zoom, cell_width, cell_height = 2, 60, 66
    sheet = Image.new("RGB", (columns * cell_width * zoom, rows * cell_height * zoom), "#1a1823")
    label = ImageDraw.Draw(sheet)
    row = 0
    for kind, forms in body_forms.items():
        for shape, directions in forms.items():
            fitted = outfits[kind][shape] if kind == "claude" else outfits[kind]
            for facing, base in directions.items():
                variants = [(skin.title(), recolor(base, kind, skin, facing == "back")) for skin in CLAUDE_COLORS]
                for outfit, headwear in zip((*GARMENT_COLORS, None), HATS):
                    dressed = Image.new("RGBA", (base.width, base.height + 8))
                    dressed.alpha_composite(base, (0, 8))
                    if outfit:
                        dressed.alpha_composite(fitted[outfit][facing], (0, 8))
                    dressed.alpha_composite(hats[kind][headwear][facing])
                    name = f"{outfit.title()} / {headwear.title()}" if outfit else headwear.title()
                    variants.append((name, dressed))

                label.text((5, row * cell_height * zoom + 2), f"{kind.title()} {shape} {facing}", fill="#f1edff")
                for column, (name, sprite) in enumerate(variants):
                    x = (column * cell_width + (cell_width - sprite.width) // 2) * zoom
                    y = (row * cell_height + cell_height - 8 - sprite.height) * zoom
                    zoomed = sprite.resize((sprite.width * zoom, sprite.height * zoom), Image.Resampling.NEAREST)
                    sheet.paste(zoomed, (x, y), zoomed)
                    label.text((column * cell_width * zoom + 5, y + zoomed.height + 2), name, fill="#ddd6fa")
                row += 1
    sheet.save(path)


def fit_outfits(image, kind):
    return {
        name: {facing: clothing(image, kind, name, facing == "back") for facing in FACINGS}
        for name in GARMENT_COLORS
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preview", type=Path)
    arguments = parser.parse_args()

    fronts = {kind: read_sprite(kind) for kind in ("claude", "codex")}
    backs = {"claude": claude_back(fronts["claude"]), "codex": codex_back(fronts["codex"])}
    body_forms = {
        kind: {"classic": {"front": front, "back": backs[kind]}}
        for kind, front in fronts.items()
    }
    for shape in SHAPES[1:]:
        body_forms["claude"][shape] = {
            facing: claude_shape(fronts["claude"], shape, facing == "back") for facing in FACINGS
        }
        body_forms["codex"][shape] = {
            "front": codex_shape(fronts["codex"], shape, False),
            "back": codex_shape(backs["codex"], shape, True),
        }
    tables = {
        "front": {
            kind: {skin: recolor(image, kind, skin, False) for skin in CODEX_HUES}
            for kind, image in fronts.items()
        },
        "rear": {
            kind: {skin: recolor(image, kind, skin, True) for skin in CLAUDE_COLORS}
            for kind, image in backs.items()
        },
        "bodies": {
            kind: {
                shape: {
                    facing: {skin: recolor(image, kind, skin, facing == "back") for skin in CLAUDE_COLORS}
                    for facing, image in form.items()
                }
                for shape, form in forms.items() if shape != "classic"
            }
            for kind, forms in body_forms.items()
        },
        "clothing": {
            "claude": {shape: fit_outfits(form["front"], "claude") for shape, form in body_forms["claude"].items()},
            "codex": fit_outfits(fronts["codex"], "codex"),
        },
        "hats": {
            kind: {
                name: {"front": hat(image, kind, name, False), "back": hat(image, kind, name, True)}
                for name in HATS
            }
            for kind, image in fronts.items()
        },
    }
    (ROOT / "client/wardrobe-art.ts").write_text(PRELUDE + "\n" + "\n".join(type_script(name, table) for name, table in tables.items()), encoding="utf-8")
    if arguments.preview:
        preview(arguments.preview, body_forms, tables)


if __name__ == "__main__":
    main()
