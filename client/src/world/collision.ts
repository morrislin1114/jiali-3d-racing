import { closestOnRing, nearestRoad, nearbyBuildings, networkExtent, pointInRing } from "./osm";
import { closestOnTrack, type TrackRuntime } from "../game/track";

export type SlideHit = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hit: boolean;
  spark: boolean;
};

const RADIUS = 1.35;
const EXTENT = networkExtent();

function removeInward(vx: number, vy: number, nx: number, ny: number): { vx: number; vy: number } {
  const nlen = Math.hypot(nx, ny) || 1;
  nx /= nlen;
  ny /= nlen;
  const vn = vx * nx + vy * ny;
  if (vn < 0) {
    vx -= vn * nx;
    vy -= vn * ny;
  }
  return { vx, vy };
}

function worstBuilding(x: number, y: number): { nx: number; ny: number; push: number } | null {
  let worst: { nx: number; ny: number; push: number } | null = null;
  for (const b of nearbyBuildings({ x, y })) {
    const inside = pointInRing({ x, y }, b.p);
    const edge = closestOnRing({ x, y }, b.p);
    if (!inside && edge.distM >= RADIUS) continue;
    let nx = x - edge.point.x;
    let ny = y - edge.point.y;
    if (inside || Math.hypot(nx, ny) < 1e-4) {
      nx = edge.nx;
      ny = edge.ny;
      const outward = (x - edge.point.x) * nx + (y - edge.point.y) * ny;
      if (inside ? outward > 0 : outward < 0) {
        nx = -nx;
        ny = -ny;
      }
      if (inside) {
        nx = -nx;
        ny = -ny;
      }
    }
    const push = inside ? edge.distM + RADIUS + 0.12 : RADIUS - edge.distM + 0.08;
    if (!worst || push > worst.push) worst = { nx, ny, push };
  }
  return worst;
}

export function resolveWorldCollision(
  x: number,
  y: number,
  vx: number,
  vy: number,
  track: TrackRuntime | null,
): SlideHit {
  const inVx = vx;
  const inVy = vy;
  const inSpeed = Math.hypot(vx, vy);
  let hit = false;
  for (let i = 0; i < 4; i++) {
    const wall = worstBuilding(x, y);
    if (!wall) break;
    const nlen = Math.hypot(wall.nx, wall.ny) || 1;
    const nx = wall.nx / nlen;
    const ny = wall.ny / nlen;
    x += nx * wall.push;
    y += ny * wall.push;
    const slid = removeInward(vx, vy, nx, ny);
    vx = slid.vx;
    vy = slid.vy;
    hit = true;
  }
  if (worstBuilding(x, y)) {
    const road = nearestRoad({ x, y });
    if (road) {
      const dx = road.point.x - x;
      const dy = road.point.y - y;
      const d = Math.hypot(dx, dy) || 1;
      x += (dx / d) * Math.min(2.4, d);
      y += (dy / d) * Math.min(2.4, d);
      hit = true;
    }
  }

  if (track && track.kind === "circuit" && track.nodes.length >= 2) {
    const on = closestOnTrack(track, { x, y });
    const half = track.widthM / 2 + 1.6;
    if (on.distM > half) {
      const nx = (on.point.x - x) / (on.distM || 1);
      const ny = (on.point.y - y) / (on.distM || 1);
      x += nx * (on.distM - half + 0.1);
      y += ny * (on.distM - half + 0.1);
      const slid = removeInward(vx, vy, nx, ny);
      vx = slid.vx;
      vy = slid.vy;
      hit = true;
    }
  }

  const pad = 18;
  if (x < EXTENT.minX - pad) {
    x = EXTENT.minX - pad;
    vx = Math.abs(vx) * 0.35;
    hit = true;
  } else if (x > EXTENT.maxX + pad) {
    x = EXTENT.maxX + pad;
    vx = -Math.abs(vx) * 0.35;
    hit = true;
  }
  if (y < EXTENT.minY - pad) {
    y = EXTENT.minY - pad;
    vy = Math.abs(vy) * 0.35;
    hit = true;
  } else if (y > EXTENT.maxY + pad) {
    y = EXTENT.maxY + pad;
    vy = -Math.abs(vy) * 0.35;
    hit = true;
  }

  if (hit && inSpeed > 2) {
    const out = Math.hypot(vx, vy);
    if (out < inSpeed * 0.62) {
      const tx = out > 0.25 ? vx / out : inVx / inSpeed;
      const ty = out > 0.25 ? vy / out : inVy / inSpeed;
      vx = tx * inSpeed * 0.78;
      vy = ty * inSpeed * 0.78;
    }
  }

  return { x, y, vx, vy, hit, spark: hit && Math.hypot(vx, vy) > 6 };
}

export function resolveTrafficBump(
  x: number,
  y: number,
  vx: number,
  vy: number,
  ox: number,
  oy: number,
  radius = 3.1,
): SlideHit {
  const dx = x - ox;
  const dy = y - oy;
  const d = Math.hypot(dx, dy);
  if (d >= radius || d < 1e-4) return { x, y, vx, vy, hit: false, spark: false };
  const nx = dx / d;
  const ny = dy / d;
  x += nx * (radius - d + 0.05);
  y += ny * (radius - d + 0.05);
  const slid = removeInward(vx, vy, nx, ny);
  return { x, y, vx: slid.vx, vy: slid.vy, hit: true, spark: Math.hypot(slid.vx, slid.vy) > 6 };
}
