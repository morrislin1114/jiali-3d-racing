#!/usr/bin/env node
/**
 * Fetch the full Tainan Jiali District OSM road network + building footprints
 * and bake a compact static JSON for instant client load.
 *
 * Data © OpenStreetMap contributors (ODbL 1.0)
 * https://www.openstreetmap.org/copyright
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(ROOT, "client/src/data/jialiOsmNetwork.json");

const BBOX = { south: 23.148, west: 120.16, north: 23.182, east: 120.195 };
const ORIGIN = { lat: 23.1636, lon: 120.1773 };
const METERS_PER_DEG_LAT = 111320;

const OVERPASS_MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

const KEEP_HIGHWAY = new Set([
  "motorway",
  "motorway_link",
  "trunk",
  "trunk_link",
  "primary",
  "primary_link",
  "secondary",
  "secondary_link",
  "tertiary",
  "tertiary_link",
  "unclassified",
  "residential",
  "living_street",
  "service",
]);

const ROAD_WIDTH = {
  motorway: 16,
  motorway_link: 10,
  trunk: 15,
  trunk_link: 10,
  primary: 14,
  primary_link: 9,
  secondary: 12,
  secondary_link: 8,
  tertiary: 10,
  tertiary_link: 8,
  unclassified: 8,
  residential: 7,
  living_street: 6,
  service: 5,
};

function metersPerDegLng(lat) {
  return METERS_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
}

function toLocal(lat, lon) {
  return {
    x: (lon - ORIGIN.lon) * metersPerDegLng(ORIGIN.lat),
    y: (lat - ORIGIN.lat) * METERS_PER_DEG_LAT,
  };
}

function q(n) {
  return Math.round(n * 10) / 10;
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function simplify(points, minStep) {
  if (points.length <= 2) return points;
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    if (dist(out[out.length - 1], points[i]) >= minStep) out.push(points[i]);
  }
  const last = points[points.length - 1];
  if (dist(out[out.length - 1], last) > 0.2) out.push(last);
  else out[out.length - 1] = last;
  return out;
}

function flatten(points) {
  const arr = [];
  for (const p of points) {
    arr.push(q(p.x), q(p.y));
  }
  return arr;
}

function ringArea(points) {
  let a = 0;
  for (let i = 0; i < points.length - 1; i++) {
    a += points[i].x * points[i + 1].y - points[i + 1].x * points[i].y;
  }
  return a / 2;
}

function closeRing(points) {
  if (!points.length) return points;
  const first = points[0];
  const last = points[points.length - 1];
  if (dist(first, last) > 0.4) points.push({ ...first });
  else points[points.length - 1] = { ...first };
  return points;
}

function buildingHeight(tags) {
  if (tags.height) {
    const h = parseFloat(String(tags.height).replace(/m$/i, ""));
    if (Number.isFinite(h) && h > 2) return Math.min(48, Math.round(h));
  }
  if (tags["building:levels"]) {
    const lv = parseFloat(tags["building:levels"]);
    if (Number.isFinite(lv) && lv > 0) return Math.min(48, Math.round(lv * 3.2));
  }
  const b = tags.building;
  if (b === "apartments" || b === "commercial" || b === "retail" || b === "office") return 14;
  if (b === "warehouse" || b === "industrial") return 9;
  if (b === "temple" || b === "church" || b === "cathedral") return 12;
  if (b === "hospital") return 18;
  if (b === "house" || b === "residential" || b === "detached") return 7;
  return 9;
}

const QUERY = `
[out:json][timeout:180];
(
  way["highway"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  way["building"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  way["leisure"="park"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  way["landuse"~"^(grass|recreation_ground|village_green)$"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  node["name"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  way["name"]["amenity"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  way["name"]["tourism"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  way["name"]["building"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  node["amenity"="place_of_worship"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
);
out geom;
`.trim();

async function fetchOverpass() {
  let lastError = null;
  for (const url of OVERPASS_MIRRORS) {
    try {
      console.log(`Querying ${url} ...`);
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
          "user-agent": "jiali-3d-racing/4.0 (static OSM bake; contact via GitHub issues)",
        },
        body: `data=${encodeURIComponent(QUERY)}`,
      });
      if (!res.ok) {
        lastError = new Error(`${url} HTTP ${res.status}`);
        console.warn(lastError.message);
        continue;
      }
      const json = await res.json();
      if (!json?.elements?.length) {
        lastError = new Error(`${url} returned no elements`);
        console.warn(lastError.message);
        continue;
      }
      console.log(`Got ${json.elements.length} elements from ${url}`);
      return json;
    } catch (err) {
      lastError = err;
      console.warn(`${url} failed:`, err?.message ?? err);
    }
  }
  throw lastError ?? new Error("All Overpass mirrors failed");
}

function bake(osm) {
  const roads = [];
  const buildings = [];
  const parks = [];
  const named = [];

  for (const el of osm.elements) {
    const tags = el.tags || {};
    if (el.type === "node" && (tags.name || tags.amenity === "place_of_worship")) {
      const xy = toLocal(el.lat, el.lon);
      named.push({ n: tags.name || tags.amenity, x: q(xy.x), y: q(xy.y) });
      continue;
    }
    const geom = el.geometry || [];
    if (el.type === "way" && tags.name && !tags.highway && geom.length) {
      const mid = geom[Math.floor(geom.length / 2)];
      const xy = toLocal(mid.lat, mid.lon);
      named.push({ n: tags.name, x: q(xy.x), y: q(xy.y) });
    }
    if (geom.length < 2) continue;
    const pts = geom.map((p) => toLocal(p.lat, p.lon));

    if (tags.highway && KEEP_HIGHWAY.has(tags.highway)) {
      const simplified = simplify(pts, tags.highway === "service" ? 6 : 3.5);
      if (simplified.length < 2) continue;
      const name = tags.name || tags["name:zh"] || "";
      const ref = tags.ref || "";
      let width = ROAD_WIDTH[tags.highway] ?? 7;
      if (name === "中山路" || name === "光復路" || name === "延平路" || name === "佳東路") {
        width = Math.max(width, 12);
      }
      roads.push({
        n: name,
        r: ref,
        c: tags.highway,
        w: width,
        p: flatten(simplified),
      });
      continue;
    }

    if (tags.building && pts.length >= 4) {
      const ring = closeRing(simplify(pts, 1.6));
      if (ring.length < 4) continue;
      if (Math.abs(ringArea(ring)) < 12) continue;
      buildings.push({
        h: buildingHeight(tags),
        p: flatten(ring),
      });
      continue;
    }

    if ((tags.leisure === "park" || tags.landuse) && pts.length >= 4) {
      const ring = closeRing(simplify(pts, 3));
      if (ring.length < 4) continue;
      parks.push({ p: flatten(ring) });
    }
  }

  roads.sort((a, b) => (b.w - a.w) || a.n.localeCompare(b.n, "zh-Hant"));

  return {
    attribution: "© OpenStreetMap contributors (ODbL 1.0)",
    license: "https://opendatacommons.org/licenses/odbl/1-0/",
    copyright: "https://www.openstreetmap.org/copyright",
    origin: ORIGIN,
    bbox: BBOX,
    generatedAt: new Date().toISOString().slice(0, 10),
    roads,
    buildings,
    parks,
    named: named.slice(0, 400),
    landmarks: {
      roundabout: { name: "佳里圓環", lat: 23.1636, lon: 120.1773 },
      temple: { name: "金唐殿", lat: 23.1612, lon: 120.1766 },
      sugar: { name: "蕭壠文化園區", lat: 23.17294, lon: 120.17935 },
      medical: { name: "佳里醫療園區", lat: 23.1817, lon: 120.1837 },
    },
  };
}

async function main() {
  const osm = await fetchOverpass();
  const baked = bake(osm);
  await mkdir(dirname(OUT), { recursive: true });
  const json = JSON.stringify(baked);
  await writeFile(OUT, json);
  const names = new Set(baked.roads.map((r) => r.n).filter(Boolean));
  console.log(
    JSON.stringify(
      {
        out: OUT,
        bytes: json.length,
        roads: baked.roads.length,
        buildings: baked.buildings.length,
        parks: baked.parks.length,
        named: baked.named.length,
        uniqueRoadNames: names.size,
        sampleNames: [...names].slice(0, 24),
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
