# -*- coding: utf-8 -*-
"""Draws the diagrams used in the project documentation.

Everything here is generated rather than hand-drawn, so a change to the system
is a change to this file and not to a picture nobody can edit. The campus
network figure is plotted from `campus-network.json`, which was exported from
the live database, so it shows the paths that actually exist.

Run:  python docs/figures/make-figures.py
"""

import json
import math
import os

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))

# Supersampling factor. Everything is drawn this many times larger than the
# final image and shrunk at the end, which is what gives smooth diagonals and
# readable small text in print.
S = 3

INDIGO = (36, 30, 92)
VIOLET = (58, 47, 160)
SAFFRON = (232, 118, 12)
SAFFRON_LT = (255, 242, 228)
TEAL = (15, 122, 95)
CLAY = (178, 59, 46)
SKY = (26, 95, 168)
LEAF = (62, 142, 78)
HOSTEL = (201, 124, 18)
PAPER = (245, 244, 249)
LINE = (214, 211, 226)
INK = (23, 20, 50)
MUTED = (120, 116, 140)
WHITE = (255, 255, 255)

CATEGORY_COLOUR = {
    "academic": TEAL,
    "hostel": HOSTEL,
    "temple": CLAY,
    "admin": SKY,
    "sports": LEAF,
    "facility": VIOLET,
}

FONT_DIR = "C:/Windows/Fonts"


def font(size, bold=False):
    name = "arialbd.ttf" if bold else "arial.ttf"
    return ImageFont.truetype(os.path.join(FONT_DIR, name), size * S)


def canvas(width, height, background=WHITE):
    image = Image.new("RGB", (width * S, height * S), background)
    return image, ImageDraw.Draw(image)


def save(image, name, width):
    """Downsample to 1.5x the logical width — enough detail for 200 dpi print."""
    target = (int(image.width / S * 1.5), int(image.height / S * 1.5))
    image.resize(target, Image.LANCZOS).save(os.path.join(HERE, name))
    print("  %-28s %d x %d" % (name, target[0], target[1]))


def box(draw, x, y, w, h, fill=WHITE, outline=LINE, width=1, radius=10):
    draw.rounded_rectangle(
        [x * S, y * S, (x + w) * S, (y + h) * S],
        radius=radius * S,
        fill=fill,
        outline=outline,
        width=int(width * S),
    )


def text(draw, x, y, string, size=11, bold=False, colour=INK, anchor="la"):
    draw.text((x * S, y * S), string, font=font(size, bold), fill=colour, anchor=anchor)


def centred(draw, x, y, w, string, size=11, bold=False, colour=INK):
    text(draw, x + w / 2, y, string, size=size, bold=bold, colour=colour, anchor="ma")


def arrow(draw, start, end, colour=MUTED, width=1.6, head=7, dashed=False):
    (x1, y1), (x2, y2) = start, end
    angle = math.atan2(y2 - y1, x2 - x1)
    # Stop the shaft short so the line does not poke through the arrowhead.
    sx, sy = x2 - math.cos(angle) * head * 0.8, y2 - math.sin(angle) * head * 0.8

    if dashed:
        total = math.hypot(sx - x1, sy - y1)
        step = 6
        drawn = 0
        while drawn < total:
            a = drawn / total
            b = min(1.0, (drawn + step * 0.6) / total)
            draw.line(
                [
                    ((x1 + (sx - x1) * a) * S, (y1 + (sy - y1) * a) * S),
                    ((x1 + (sx - x1) * b) * S, (y1 + (sy - y1) * b) * S),
                ],
                fill=colour,
                width=int(width * S),
            )
            drawn += step
    else:
        draw.line([(x1 * S, y1 * S), (sx * S, sy * S)], fill=colour, width=int(width * S))

    left = angle + math.radians(150)
    right = angle - math.radians(150)
    draw.polygon(
        [
            (x2 * S, y2 * S),
            ((x2 + math.cos(left) * head) * S, (y2 + math.sin(left) * head) * S),
            ((x2 + math.cos(right) * head) * S, (y2 + math.sin(right) * head) * S),
        ],
        fill=colour,
    )


def label(draw, x, y, string, size=8.5, colour=MUTED, background=WHITE):
    """A short caption sitting on top of a connector line."""
    f = font(size)
    box_size = draw.textbbox((0, 0), string, font=f)
    pad = 3 * S
    draw.rectangle(
        [
            x * S - (box_size[2] - box_size[0]) / 2 - pad,
            y * S - pad,
            x * S + (box_size[2] - box_size[0]) / 2 + pad,
            y * S + (box_size[3] - box_size[1]) + pad,
        ],
        fill=background,
    )
    draw.text((x * S, y * S), string, font=f, fill=colour, anchor="ma")


# ===========================================================================
# 1. System architecture
# ===========================================================================


def figure_architecture():
    W, H = 560, 400
    image, draw = canvas(W, H, PAPER)

    text(draw, W / 2, 14, "DSVV GPS — System Architecture", 14, True, INDIGO, "ma")
    text(draw, W / 2, 34, "Two client applications, one managed backend, no server of our own",
         9.5, False, MUTED, "ma")

    # ---- client tier ----
    box(draw, 30, 62, 220, 96, WHITE, INDIGO, 1.6, 12)
    text(draw, 44, 74, "Mobile Application", 11.5, True, INDIGO)
    text(draw, 44, 92, "React Native · Expo · TypeScript", 8.5, False, MUTED)
    for i, line in enumerate([
        "Map · Buildings · Tourist Mode",
        "QR scanner · Audio guide · AR view",
        "Turn-by-turn navigation · Offline cache",
    ]):
        text(draw, 44, 108 + i * 14, line, 9, False, INK)

    box(draw, 310, 62, 220, 96, WHITE, TEAL, 1.6, 12)
    text(draw, 324, 74, "Admin Dashboard", 11.5, True, TEAL)
    text(draw, 324, 92, "React · Vite · Tailwind CSS", 8.5, False, MUTED)
    for i, line in enumerate([
        "Content management · Media upload",
        "QR Centre and print sheets",
        "Path drawing · Visitor analytics",
    ]):
        text(draw, 324, 108 + i * 14, line, 9, False, INK)


    # ---- backend tier ----
    box(draw, 30, 200, 500, 118, WHITE, VIOLET, 1.6, 12)
    text(draw, 44, 210, "Supabase  (managed PostgreSQL)", 11.5, True, VIOLET)

    services = [
        ("PostgreSQL", "8 tables, 1 view,\n3 analytics functions", 46, 232),
        ("Row Level\nSecurity", "Every table denies\nby default", 168, 232),
        ("Auth", "Email + password,\nsign-up disabled", 290, 232),
        ("Storage", "'media' bucket,\npublic read", 412, 232),
    ]
    for title, body, x, y in services:
        box(draw, x, y, 106, 74, PAPER, LINE, 1, 8)
        centred(draw, x, y + 8, 106, title.split("\n")[0], 9.5, True, INDIGO)
        offset = 0
        if "\n" in title:
            centred(draw, x, y + 20, 106, title.split("\n")[1], 9.5, True, INDIGO)
            offset = 12
        for i, line in enumerate(body.split("\n")):
            centred(draw, x, y + 26 + offset + i * 12, 106, line, 8, False, MUTED)

    # ---- external services ----
    box(draw, 30, 336, 240, 48, WHITE, SAFFRON, 1.4, 10)
    text(draw, 44, 346, "Mapbox", 10.5, True, SAFFRON)
    text(draw, 44, 362, "Map tiles, satellite imagery, road fallback", 8.5, False, MUTED)

    box(draw, 290, 336, 240, 48, WHITE, LINE, 1.4, 10)
    text(draw, 304, 346, "Vercel  ·  EAS Build", 10.5, True, INK)
    text(draw, 304, 362, "Dashboard hosting  ·  Android builds and OTA", 8.5, False, MUTED)

    # ---- connectors ----
    arrow(draw, (140, 162), (140, 200), INDIGO)
    label(draw, 140, 172, "anonymous visitor  ·  anon key  ·  read only", 8, MUTED, PAPER)
    arrow(draw, (420, 162), (420, 200), TEAL)
    label(draw, 420, 172, "signed-in staff  ·  session  ·  read and write", 8, MUTED, PAPER)

    arrow(draw, (110, 318), (110, 336), MUTED, dashed=True)
    arrow(draw, (150, 336), (150, 318), MUTED, dashed=True)
    arrow(draw, (400, 318), (400, 336), MUTED, dashed=True)

    save(image, "fig-architecture.png", W)


# ===========================================================================
# 2. Entity relationship diagram
# ===========================================================================


def figure_er():
    W, H = 560, 470
    image, draw = canvas(W, H, WHITE)

    text(draw, W / 2, 12, "Database Schema", 14, True, INDIGO, "ma")
    text(draw, W / 2, 32, "8 application tables. Dashed lines are foreign keys.",
         9, False, MUTED, "ma")

    tables = {
        "buildings": (24, 58, [
            "id  uuid  PK", "slug  text  UNIQUE", "name / name_hi", "category",
            "latitude, longitude", "description / _hi", "photos[] · cover_photo",
            "facilities[] · floor_guide", "is_active", "…36 columns",
        ], INDIGO),
        "tourist_spots": (206, 58, [
            "id  uuid  PK", "slug  text  UNIQUE", "name / name_hi", "category",
            "latitude, longitude", "dress_code / _hi", "photography_allowed",
            "panorama_url", "is_active",
        ], SAFFRON),
        "photo_spots": (388, 58, [
            "id  uuid  PK", "name / name_hi", "best_time / _hi",
            "latitude, longitude", "sample_photos[]", "is_active",
        ], VIOLET),
        "building_views": (24, 236, [
            "id  uuid  PK", "building_id  FK", "viewed_at",
        ], TEAL),
        "visitor_checkins": (24, 322, [
            "id  uuid  PK", "gate  text", "checked_in_at",
        ], TEAL),
        "campus_paths": (206, 236, [
            "id  uuid  PK", "name  text", "points  jsonb", "is_accessible",
            "is_lit", "is_active",
        ], SKY),
        "path_recordings": (206, 352, [
            "id  uuid  PK", "points  jsonb", "recorded_at",
        ], SKY),
        "admins": (388, 236, [
            "user_id  uuid  PK/FK", "email  text", "added_at",
        ], CLAY),
        "auth.users": (388, 336, [
            "id  uuid  PK", "email", "(managed by Supabase)",
        ], MUTED),
    }

    positions = {}
    for name, (x, y, columns, colour) in tables.items():
        w = 150
        h = 26 + len(columns) * 13 + 8
        box(draw, x, y, w, h, WHITE, colour, 1.4, 8)
        draw.rounded_rectangle(
            [x * S, y * S, (x + w) * S, (y + 22) * S], radius=8 * S, fill=colour
        )
        draw.rectangle([x * S, (y + 14) * S, (x + w) * S, (y + 22) * S], fill=colour)
        text(draw, x + 8, y + 5, name, 9.5, True, WHITE)
        for i, column in enumerate(columns):
            key = "PK" in column or "FK" in column or "UNIQUE" in column
            text(draw, x + 8, y + 28 + i * 13, column, 8,
                 key, INK if key else MUTED)
        positions[name] = (x, y, w, h)

    def link(a, b, text_label):
        ax, ay, aw, ah = positions[a]
        bx, by, bw, bh = positions[b]
        start = (ax + aw / 2, ay)
        end = (bx + bw / 2, by + bh)
        if abs(ax - bx) > 100:  # side by side
            start = (ax, ay + ah / 2)
            end = (bx + bw, by + bh / 2)
        arrow(draw, start, end, MUTED, 1.2, 6, dashed=True)
        label(draw, (start[0] + end[0]) / 2, (start[1] + end[1]) / 2 - 5, text_label, 7.5)

    link("building_views", "buildings", "on delete cascade")
    link("admins", "auth.users", "on delete cascade")

    # Legend for the tables that are event streams rather than content.
    box(draw, 24, 438, 512, 22, PAPER, LINE, 1, 6)
    text(draw, 34, 443, "Content tables:", 8.5, True, INK)
    text(draw, 112, 443, "buildings · tourist_spots · photo_spots · campus_paths", 8.5, False, MUTED)
    text(draw, 330, 443, "Event tables:", 8.5, True, INK)
    text(draw, 396, 443, "building_views · visitor_checkins", 8.5, False, MUTED)

    save(image, "fig-er.png", W)


# ===========================================================================
# 3. The campus path network, plotted from live data
# ===========================================================================


def figure_network():
    data = json.load(open(os.path.join(HERE, "campus-network.json"), encoding="utf-8"))

    points = [p for path in data["paths"] for p in path["points"]]
    places = (
        [(b["longitude"], b["latitude"], b["name"], CATEGORY_COLOUR.get(b["category"], MUTED))
         for b in data["buildings"]]
        + [(s["longitude"], s["latitude"], s["name"], SAFFRON) for s in data["spots"]]
        + [(p["longitude"], p["latitude"], p["name"], VIOLET) for p in data["photo"]]
    )
    points += [(lng, lat) for lng, lat, _, _ in places]

    min_lng = min(p[0] for p in points)
    max_lng = max(p[0] for p in points)
    min_lat = min(p[1] for p in points)
    max_lat = max(p[1] for p in points)
    mid_lat = (min_lat + max_lat) / 2
    # Longitude degrees are shorter than latitude degrees this far north, so
    # the plot is scaled by cos(latitude) or the campus comes out stretched.
    lng_scale = math.cos(math.radians(mid_lat))

    W, H = 560, 430
    left, top, right, bottom = 30, 62, 30, 74
    plot_w = W - left - right
    plot_h = H - top - bottom

    span_x = (max_lng - min_lng) * lng_scale
    span_y = max_lat - min_lat
    scale = min(plot_w / span_x, plot_h / span_y) * 0.92
    off_x = left + (plot_w - span_x * scale) / 2
    off_y = top + (plot_h - span_y * scale) / 2

    def project(lng, lat):
        return (
            off_x + (lng - min_lng) * lng_scale * scale,
            off_y + (max_lat - lat) * scale,
        )

    image, draw = canvas(W, H, WHITE)
    text(draw, W / 2, 12, "Campus Footpath Network", 14, True, INDIGO, "ma")
    text(draw, W / 2, 32,
         "%d traced paths · %d survey points · %.2f km · plotted from the live database"
         % (len(data["paths"]),
            sum(len(p["points"]) for p in data["paths"]),
            _network_length(data["paths"]) / 1000),
         9, False, MUTED, "ma")

    box(draw, 20, 52, W - 40, H - 118, PAPER, LINE, 1, 10)

    PATH_COLOUR = (108, 100, 168)
    for path in data["paths"]:
        line = [project(lng, lat) for lng, lat in path["points"]]
        draw.line([(x * S, y * S) for x, y in line], fill=PATH_COLOUR,
                  width=int(2.6 * S), joint="curve")
        for x, y in line:
            draw.ellipse([(x - 1.3) * S, (y - 1.3) * S, (x + 1.3) * S, (y + 1.3) * S],
                         fill=INDIGO)

    # Labels, pushed apart so the cluster at the centre of campus stays legible.
    # Anything moved off its marker gets a leader line back to it.
    for lng, lat, _, colour in places:
        x, y = project(lng, lat)
        draw.ellipse([(x - 5) * S, (y - 5) * S, (x + 5) * S, (y + 5) * S],
                     fill=colour, outline=WHITE, width=int(1.6 * S))

    placed = []
    for lng, lat, name, _ in sorted(places, key=lambda p: -p[1]):
        x, y = project(lng, lat)
        label_y = y - 5
        while any(abs(label_y - other) < 12 for other in placed):
            label_y += 12
        placed.append(label_y)

        if abs(label_y - (y - 5)) > 1:
            draw.line([((x + 6) * S, y * S), ((x + 12) * S, (label_y + 4) * S)],
                      fill=(170, 166, 188), width=int(1 * S))
        text(draw, x + 14, label_y, name, 7.5, True, INK)

    # Scale bar: 100 m in projected units.
    metres_per_degree_lat = 111_320
    hundred_metres = (100 / metres_per_degree_lat) * scale
    bar_y = H - 78
    draw.line([(38 * S, bar_y * S), ((38 + hundred_metres) * S, bar_y * S)],
              fill=INK, width=int(2 * S))
    for end in (38, 38 + hundred_metres):
        draw.line([(end * S, (bar_y - 3) * S), (end * S, (bar_y + 3) * S)],
                  fill=INK, width=int(2 * S))
    text(draw, 38 + hundred_metres / 2, bar_y + 6, "100 m", 8, False, MUTED, "ma")

    # North arrow.
    arrow(draw, (W - 44, bar_y + 4), (W - 44, bar_y - 12), INK, 1.6, 6)
    text(draw, W - 44, bar_y + 6, "N", 8.5, True, INK, "ma")

    x = 30
    draw.line([(x * S, (H - 26) * S), ((x + 16) * S, (H - 26) * S)],
              fill=PATH_COLOUR, width=int(2.6 * S))
    text(draw, x + 20, H - 31, "Traced footpath", 8, False, MUTED)
    x += 100

    for name, colour in [("Academic", TEAL), ("Hostel", HOSTEL), ("Temple", CLAY),
                         ("Administrative", SKY), ("Facility", VIOLET),
                         ("Tourist / photo spot", SAFFRON)]:
        draw.ellipse([x * S, (H - 30) * S, (x + 8) * S, (H - 22) * S], fill=colour)
        text(draw, x + 12, H - 31, name, 8, False, MUTED)
        x += 24 + len(name) * 4.3

    save(image, "fig-campus-network.png", W)


def _network_length(paths):
    total = 0.0
    for path in paths:
        pts = path["points"]
        for i in range(len(pts) - 1):
            total += _haversine(pts[i], pts[i + 1])
    return total


def _haversine(a, b):
    radius = 6_371_000
    lat1, lat2 = math.radians(a[1]), math.radians(b[1])
    d_lat = lat2 - lat1
    d_lng = math.radians(b[0] - a[0])
    h = math.sin(d_lat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(d_lng / 2) ** 2
    return 2 * radius * math.asin(math.sqrt(h))


# ===========================================================================
# 4. How a walking route is chosen
# ===========================================================================


def figure_routing():
    W, H = 560, 424
    image, draw = canvas(W, H, WHITE)

    text(draw, W / 2, 12, "Choosing a Walking Route", 14, True, INDIGO, "ma")
    text(draw, W / 2, 32, "The campus network is preferred; Mapbox is the fallback, not the default",
         9, False, MUTED, "ma")

    def node(x, y, w, h, title, body, colour, fill=WHITE):
        box(draw, x, y, w, h, fill, colour, 1.5, 9)
        centred(draw, x, y + 9, w, title, 9.5, True, colour)
        for i, line in enumerate(body):
            centred(draw, x, y + 25 + i * 12, w, line, 8, False, MUTED)

    node(210, 56, 140, 40, "Visitor taps “Walk here”", ["destination chosen"], INDIGO)

    node(190, 118, 180, 52, "Are both ends within 60 m",
         ["of a traced campus path?", "distanceToNetwork()"], SKY, PAPER)

    node(24, 200, 190, 66, "Campus routing  (preferred)",
         ["Dijkstra over the path graph",
          "Turn instructions from geometry",
          "No network call · works offline"], TEAL)

    node(346, 200, 190, 66, "Mapbox Directions  (fallback)",
         ["Walking profile over roads",
          "12-second timeout",
          "Detour check: routed ÷ direct > 1.8"], SAFFRON)

    node(186, 296, 188, 54, "Turn-by-turn guidance",
         ["Voice in English or Hindi", "Off-route after 35 m for 3 fixes"], INDIGO)

    node(24, 300, 140, 36, "Step-free requested?",
         ["drop non-accessible edges"], VIOLET, PAPER)

    node(396, 300, 140, 36, "Detour detected?",
         ["offer the direct bearing"], CLAY, PAPER)

    arrow(draw, (280, 96), (280, 118), MUTED)
    arrow(draw, (250, 170), (140, 200), TEAL)
    label(draw, 180, 176, "yes", 8, TEAL)
    arrow(draw, (310, 170), (420, 200), SAFFRON)
    label(draw, 380, 176, "no", 8, SAFFRON)
    arrow(draw, (140, 266), (248, 296), MUTED)
    arrow(draw, (420, 266), (312, 296), MUTED)
    arrow(draw, (94, 266), (94, 300), VIOLET, dashed=True)
    arrow(draw, (466, 266), (466, 300), CLAY, dashed=True)

    box(draw, 24, 362, 512, 48, PAPER, LINE, 1, 8)
    text(draw, 36, 369, "Why the fallback is second", 8.5, True, INK)
    text(draw, 36, 383,
         "A survey of OpenStreetMap within 700 m of the campus centre returned 129 mapped ways,",
         8, False, MUTED)
    text(draw, 36, 395,
         "not one of them a footpath. One measured route covered 500 m of campus in 1.67 km of public road.",
         8, False, MUTED)

    save(image, "fig-routing.png", W)


# ===========================================================================
# 5. What happens to a photograph
# ===========================================================================


def figure_pipeline():
    W, H = 560, 250
    image, draw = canvas(W, H, WHITE)

    text(draw, W / 2, 12, "Image Upload Pipeline", 14, True, INDIGO, "ma")
    text(draw, W / 2, 32, "All of it in the admin's browser, before a byte reaches the server",
         9, False, MUTED, "ma")

    stages = [
        ("Dropped file", ["JPEG or PNG", "from a camera", "4–8 MB"], MUTED),
        ("Canvas resize", ["Longest edge", "to 1600 px", "(400 px thumb)"], SKY),
        ("WebP encode", ["quality 0.82", "EXIF, including", "GPS, dropped"], TEAL),
        ("Upload", ["Supabase Storage", "'media' bucket", "≈ 200 KB"], VIOLET),
        ("Public URL", ["stored in", "photos[] or", "cover_photo"], SAFFRON),
    ]

    x = 24
    width = 88
    for index, (title, body, colour) in enumerate(stages):
        box(draw, x, 76, width, 82, WHITE, colour, 1.5, 9)
        centred(draw, x, 86, width, title, 9.5, True, colour)
        for i, line in enumerate(body):
            centred(draw, x, 106 + i * 13, width, line, 8, False, MUTED)
        if index < len(stages) - 1:
            arrow(draw, (x + width + 2, 117), (x + width + 16, 117), MUTED, head=6)
        x += width + 18

    box(draw, 24, 178, 512, 52, PAPER, LINE, 1, 8)
    text(draw, 36, 186, "Two consequences worth defending in the viva", 9, True, INK)
    text(draw, 36, 201,
         "Storage:  a 1 GB free tier holds roughly 5,000 photographs at 200 KB, against 150 at 6 MB.",
         8.5, False, MUTED)
    text(draw, 36, 214,
         "Privacy:  re-encoding through a canvas discards EXIF, so the GPS coordinates in a staff "
         "member's photograph never leave their machine.",
         8.5, False, MUTED)

    save(image, "fig-pipeline.png", W)


if __name__ == "__main__":
    print("Drawing figures into %s" % HERE)
    figure_architecture()
    figure_er()
    figure_network()
    figure_routing()
    figure_pipeline()
    print("done")
