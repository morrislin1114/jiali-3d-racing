#!/usr/bin/env python3
"""Generate independent track nodes and offline fallback GeoJSON for Jiali.

Track nodes are original artistic routing stored separately from OSM.
Fallback geometry is a simplified local extract used only when remote tiles fail.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OSM_PATH = Path("/tmp/jiali-osm.json")
OUT_TRACK = ROOT / "client/src/game/trackData.ts"
OUT_FALLBACK = ROOT / "client/src/map/fallbackGeojson.ts"

ORIGIN = (120.17655, 23.16119)  # 佳里金唐殿 artistic anchor


def meters(a, b):
    lat = (a[1] + b[1]) / 2
    dx = (a[0] - b[0]) * 111320 * math.cos(math.radians(lat))
    dy = (a[1] - b[1]) * 111320
    return math.hypot(dx, dy)


def densify(points, step=18.0):
    if len(points) < 2:
        return points[:]
    out = [points[0]]
    for i in range(len(points) - 1):
        a, b = points[i], points[i + 1]
        d = meters(a, b)
        n = max(1, int(d / step))
        for k in range(1, n + 1):
            t = k / n
            out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    # close loop if needed
    return out


def path_length(points):
    total = 0.0
    for i in range(len(points) - 1):
        total += meters(points[i], points[i + 1])
    return total


def round_pt(p, n=6):
    return [round(p[0], n), round(p[1], n)]


# Original artistic circuit grounded on real Jiali streets.
# Start/finish in front of 金唐殿 on 中山路, north through urban blocks,
# east to 延平路, high-speed north toward 蕭壠, park/urban drift corners,
# then sprint back to the temple finish.
WAYPOINTS = [
    (120.17673, 23.16156),  # start/finish 中山路 / 金唐殿前
    (120.17669, 23.16242),
    (120.17674, 23.16313),  # 中山路 × 文化路
    (120.17736, 23.16313),
    (120.17821, 23.16314),  # 文化路 × 延平路
    (120.17820, 23.16387),
    (120.17816, 23.16552),
    (120.17837, 23.16653),
    (120.17869, 23.16815),  # 延平路 × 佳里公園 高速段
    (120.17899, 23.16967),  # toward 蕭壠
    (120.17814, 23.16978),  # 六安街 west turn
    (120.17702, 23.16994),
    (120.17608, 23.16870),  # 佳里公園 / 安北 urban drift
    (120.17640, 23.16720),
    (120.17655, 23.16560),
    (120.17670, 23.16420),
    (120.17674, 23.16313),  # back to 中山路 × 文化路
    (120.17673, 23.16242),
    (120.17673, 23.16156),  # finish
]


def build_track():
    dense = densify(WAYPOINTS, step=16.0)
    # drop duplicate consecutive
    cleaned = [dense[0]]
    for p in dense[1:]:
        if meters(cleaned[-1], p) > 1.5:
            cleaned.append(p)
    if meters(cleaned[0], cleaned[-1]) > 2:
        cleaned.append(cleaned[0])
    length = path_length(cleaned)
    # checkpoints every ~12% of lap, sequential, skip start
    checkpoints = []
    targets = [0.12, 0.24, 0.36, 0.48, 0.60, 0.72, 0.84, 0.94]
    acc = 0.0
    ti = 0
    for i in range(1, len(cleaned)):
        acc += meters(cleaned[i - 1], cleaned[i])
        if ti < len(targets) and acc / length >= targets[ti]:
            checkpoints.append(
                {
                    "id": ti + 1,
                    "lng": round(cleaned[i][0], 6),
                    "lat": round(cleaned[i][1], 6),
                    "radiusM": 22,
                }
            )
            ti += 1
    start = cleaned[0]
    # heading: next point
    nxt = cleaned[1]
    heading = math.degrees(math.atan2(nxt[0] - start[0], nxt[1] - start[1]))  # 0 north, clockwise-ish via atan2(east, north)
    return cleaned, checkpoints, length, heading


def simplify_ring(coords, tol=0.00003):
    if len(coords) <= 4:
        return coords
    out = [coords[0]]
    for p in coords[1:-1]:
        if abs(p[0] - out[-1][0]) + abs(p[1] - out[-1][1]) >= tol:
            out.append(p)
    if out[-1] != coords[-1]:
        out.append(coords[-1])
    if out[0] != out[-1]:
        out.append(out[0])
    return out if len(out) >= 4 else coords


def fallback_from_osm():
    data = json.loads(OSM_PATH.read_text())
    road_features = []
    building_features = []
    park_features = []
    keep_hw = {
        "primary",
        "secondary",
        "tertiary",
        "residential",
        "unclassified",
        "living_street",
    }
    for el in data.get("elements", []):
        tags = el.get("tags") or {}
        geom = el.get("geometry") or []
        if len(geom) < 2:
            continue
        coords = [[round(p["lon"], 5), round(p["lat"], 5)] for p in geom]
        if "highway" in tags and tags["highway"] in keep_hw:
            road_features.append(
                {
                    "type": "Feature",
                    "properties": {
                        "class": tags["highway"],
                        "name": tags.get("name") or "",
                    },
                    "geometry": {"type": "LineString", "coordinates": coords},
                }
            )
        elif "building" in tags and len(coords) >= 4:
            ring = simplify_ring(coords)
            height = 10
            b = tags.get("building")
            if b in {"apartments", "commercial", "retail", "office"}:
                height = 16
            elif b in {"house", "residential"}:
                height = 8
            elif b in {"warehouse", "industrial"}:
                height = 12
            elif b in {"temple", "church", "cathedral"}:
                height = 14
            # artistic generic extrusion only; no commercial signage textures
            building_features.append(
                {
                    "type": "Feature",
                    "properties": {"height": height, "base": 0},
                    "geometry": {"type": "Polygon", "coordinates": [ring]},
                }
            )
    # simple park blob near 佳里公園
    park_features.append(
        {
            "type": "Feature",
            "properties": {"name": "park"},
            "geometry": {
                "type": "Polygon",
                "coordinates": [[
                    [120.1766, 23.1676],
                    [120.1794, 23.1676],
                    [120.1794, 23.1696],
                    [120.1766, 23.1696],
                    [120.1766, 23.1676],
                ]],
            },
        }
    )
    return {
        "roads": {"type": "FeatureCollection", "features": road_features},
        "buildings": {"type": "FeatureCollection", "features": building_features},
        "parks": {"type": "FeatureCollection", "features": park_features},
    }


def write_ts_const(path: Path, name: str, value, extra_imports=""):
    body = json.dumps(value, ensure_ascii=False, indent=2)
    path.write_text(
        f"{extra_imports}export const {name} = {body} as const;\n",
        encoding="utf-8",
    )


def main():
    nodes, checkpoints, length, heading = build_track()
    print(f"track nodes={len(nodes)} length_m={length:.1f} heading={heading:.1f} cps={len(checkpoints)}")
    track = {
        "id": "jiali-urban-circuit",
        "name": "佳里市街環狀賽道",
        "laps": 2,
        "widthM": 14,
        "origin": {"lng": ORIGIN[0], "lat": ORIGIN[1]},
        "start": {"lng": round(nodes[0][0], 6), "lat": round(nodes[0][1], 6), "headingDeg": round(heading, 2)},
        "lengthM": round(length, 2),
        "nodes": [round_pt(p) for p in nodes],
        "checkpoints": checkpoints,
        "landmarks": {
            "temple": {"lng": 120.17655, "lat": 23.16119, "label": "金唐殿意象"},
            "sugarMill": {"lng": 120.1785, "lat": 23.1735, "label": "蕭壠紅磚倉意象"},
        },
    }
    OUT_TRACK.write_text(
        "/** Original artistic track nodes. Independent of the OSM raw database. */\n"
        + "export const TRACK = "
        + json.dumps(track, ensure_ascii=False, indent=2)
        + " as const;\n",
        encoding="utf-8",
    )
    fb = fallback_from_osm()
    print(
        "fallback roads",
        len(fb["roads"]["features"]),
        "buildings",
        len(fb["buildings"]["features"]),
    )
    OUT_FALLBACK.write_text(
        "/** Simplified local GeoJSON used only as offline / rate-limit fallback.\n"
        " * Data © OpenStreetMap contributors, licensed under ODbL 1.0 (https://opendatacommons.org/licenses/odbl/1-0/)\n"
        " */\n"
        "export const FALLBACK_ROADS = "
        + json.dumps(fb["roads"], ensure_ascii=False)
        + " as const;\n\n"
        "export const FALLBACK_BUILDINGS = "
        + json.dumps(fb["buildings"], ensure_ascii=False)
        + " as const;\n\n"
        "export const FALLBACK_PARKS = "
        + json.dumps(fb["parks"], ensure_ascii=False)
        + " as const;\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
