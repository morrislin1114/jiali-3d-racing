import raw from "../data/jialiOsmNetwork.json";
import { dist, type XY } from "../game/geo";

export type OsmRoad = {
  n: string;
  r: string;
  c: string;
  w: number;
  p: number[];
};

export type OsmBuilding = { h: number; p: number[] };
export type OsmPark = { p: number[] };
export type OsmNamed = { n: string; x: number; y: number };

export type OsmNetwork = {
  attribution: string;
  license: string;
  copyright: string;
  origin: { lat: number; lon: number };
  bbox: { south: number; west: number; north: number; east: number };
  roads: OsmRoad[];
  buildings: OsmBuilding[];
  parks: OsmPark[];
  named: OsmNamed[];
  landmarks: Record<string, { name: string; lat: number; lon: number }>;
};

export const OSM = raw as OsmNetwork;
export const OSM_ATTRIBUTION = "© OpenStreetMap contributors (ODbL 1.0)";

export type RoadHit = {
  road: OsmRoad;
  point: XY;
  distM: number;
  headingDeg: number;
  name: string;
  width: number;
};

const CELL = 48;
const roadIndex = new Map<string, number[]>();
const buildingIndex = new Map<string, number[]>();

function cellKey(ix: number, iy: number): string {
  return `${ix},${iy}`;
}

function addIndex(map: Map<string, number[]>, x: number, y: number, id: number) {
  const ix = Math.floor(x / CELL);
  const iy = Math.floor(y / CELL);
  const key = cellKey(ix, iy);
  const list = map.get(key);
  if (list) {
    if (list[list.length - 1] !== id) list.push(id);
  } else map.set(key, [id]);
}

function indexPolyline(map: Map<string, number[]>, pts: number[], id: number) {
  for (let i = 0; i < pts.length; i += 2) addIndex(map, pts[i], pts[i + 1], id);
  for (let i = 0; i < pts.length - 2; i += 2) {
    const mx = (pts[i] + pts[i + 2]) / 2;
    const my = (pts[i + 1] + pts[i + 3]) / 2;
    addIndex(map, mx, my, id);
  }
}

for (let i = 0; i < OSM.roads.length; i++) indexPolyline(roadIndex, OSM.roads[i].p, i);
for (let i = 0; i < OSM.buildings.length; i++) indexPolyline(buildingIndex, OSM.buildings[i].p, i);

export function decodePoints(flat: number[]): XY[] {
  const pts: XY[] = [];
  for (let i = 0; i < flat.length; i += 2) pts.push({ x: flat[i], y: flat[i + 1] });
  return pts;
}

export function displayRoadName(road: OsmRoad): string {
  const ref = road.r || "";
  if (ref.split(";").includes("19")) {
    return road.n ? `台19線 · ${road.n}` : "台19線";
  }
  return road.n || "佳里市區道路";
}

function nearbyIds(map: Map<string, number[]>, p: XY, radiusCells = 1): number[] {
  const ix = Math.floor(p.x / CELL);
  const iy = Math.floor(p.y / CELL);
  const seen = new Set<number>();
  const out: number[] = [];
  for (let dx = -radiusCells; dx <= radiusCells; dx++) {
    for (let dy = -radiusCells; dy <= radiusCells; dy++) {
      const list = map.get(cellKey(ix + dx, iy + dy));
      if (!list) continue;
      for (const id of list) {
        if (seen.has(id)) continue;
        seen.add(id);
        out.push(id);
      }
    }
  }
  return out;
}

function closestOnPolyline(pts: number[], p: XY): { point: XY; distM: number; headingDeg: number } {
  let bestD = Infinity;
  let bestP = { x: pts[0], y: pts[1] };
  let heading = 0;
  for (let i = 0; i < pts.length - 2; i += 2) {
    const ax = pts[i];
    const ay = pts[i + 1];
    const bx = pts[i + 2];
    const by = pts[i + 3];
    const abx = bx - ax;
    const aby = by - ay;
    const len2 = abx * abx + aby * aby || 1;
    let t = ((p.x - ax) * abx + (p.y - ay) * aby) / len2;
    t = Math.max(0, Math.min(1, t));
    const qx = ax + abx * t;
    const qy = ay + aby * t;
    const d = Math.hypot(p.x - qx, p.y - qy);
    if (d < bestD) {
      bestD = d;
      bestP = { x: qx, y: qy };
      heading = (Math.atan2(abx, aby) * 180) / Math.PI;
    }
  }
  return { point: bestP, distM: bestD, headingDeg: heading };
}

function roadScore(road: OsmRoad, distM: number): number {
  const named = road.n ? 0 : 22;
  const service = road.c === "service" ? 36 : 0;
  return distM + named + service - road.w * 0.15;
}

export function nearestRoad(p: XY, radiusCells = 2): RoadHit | null {
  const ids = nearbyIds(roadIndex, p, radiusCells);
  let best: RoadHit | null = null;
  let bestScore = Infinity;
  for (const id of ids) {
    const road = OSM.roads[id];
    const hit = closestOnPolyline(road.p, p);
    const score = roadScore(road, hit.distM);
    if (!best || score < bestScore) {
      bestScore = score;
      best = {
        road,
        point: hit.point,
        distM: hit.distM,
        headingDeg: hit.headingDeg,
        name: displayRoadName(road),
        width: road.w,
      };
    }
  }
  if (best) return best;
  for (const road of OSM.roads) {
    const hit = closestOnPolyline(road.p, p);
    const score = roadScore(road, hit.distM);
    if (!best || score < bestScore) {
      bestScore = score;
      best = {
        road,
        point: hit.point,
        distM: hit.distM,
        headingDeg: hit.headingDeg,
        name: displayRoadName(road),
        width: road.w,
      };
    }
  }
  return best;
}

export function nearbyBuildings(p: XY): OsmBuilding[] {
  return nearbyIds(buildingIndex, p, 1).map((id) => OSM.buildings[id]);
}

export function pointInRing(p: XY, flat: number[]): boolean {
  let inside = false;
  for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
    const xi = flat[i];
    const yi = flat[i + 1];
    const xj = flat[j];
    const yj = flat[j + 1];
    const intersect = yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function closestOnRing(p: XY, flat: number[]): { point: XY; distM: number; nx: number; ny: number } {
  let bestD = Infinity;
  let best = { x: flat[0], y: flat[1] };
  let nx = 1;
  let ny = 0;
  for (let i = 0; i < flat.length - 2; i += 2) {
    const ax = flat[i];
    const ay = flat[i + 1];
    const bx = flat[i + 2];
    const by = flat[i + 3];
    const abx = bx - ax;
    const aby = by - ay;
    const len2 = abx * abx + aby * aby || 1;
    let t = ((p.x - ax) * abx + (p.y - ay) * aby) / len2;
    t = Math.max(0, Math.min(1, t));
    const qx = ax + abx * t;
    const qy = ay + aby * t;
    const d = Math.hypot(p.x - qx, p.y - qy);
    if (d < bestD) {
      bestD = d;
      best = { x: qx, y: qy };
      const len = Math.hypot(abx, aby) || 1;
      nx = -aby / len;
      ny = abx / len;
    }
  }
  return { point: best, distM: bestD, nx, ny };
}

export function networkExtent(): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const road of OSM.roads) {
    for (let i = 0; i < road.p.length; i += 2) {
      minX = Math.min(minX, road.p[i]);
      maxX = Math.max(maxX, road.p[i]);
      minY = Math.min(minY, road.p[i + 1]);
      maxY = Math.max(maxY, road.p[i + 1]);
    }
  }
  return { minX, minY, maxX, maxY };
}

export function landmarkLocal(lat: number, lon: number): XY {
  const origin = OSM.origin;
  const mPerLng = 111320 * Math.cos((origin.lat * Math.PI) / 180);
  return {
    x: (lon - origin.lon) * mPerLng,
    y: (lat - origin.lat) * 111320,
  };
}

export const LANDMARKS = {
  roundabout: { id: "roundabout", name: "佳里圓環", ...landmarkLocal(23.1636, 120.1773) },
  temple: { id: "temple", name: "金唐殿", ...landmarkLocal(23.1612, 120.1766) },
  sugar: { id: "sugar", name: "蕭壠文化園區", ...landmarkLocal(23.17294, 120.17935) },
  medical: { id: "medical", name: "佳里醫療園區", ...landmarkLocal(23.1817, 120.1837) },
} as const;

export function nearestNamedRoad(p: XY): string {
  const hit = nearestRoad(p);
  if (!hit) return "佳里市區";
  if (dist(p, LANDMARKS.roundabout) < 38) return "佳里圓環";
  return hit.name;
}
