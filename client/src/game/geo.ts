export type LngLat = { lng: number; lat: number };
export type XY = { x: number; y: number };

const METERS_PER_DEG_LAT = 111320;

export function metersPerDegLng(lat: number): number {
  return METERS_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
}

export function toLocal(origin: LngLat, p: LngLat): XY {
  return {
    x: (p.lng - origin.lng) * metersPerDegLng(origin.lat),
    y: (p.lat - origin.lat) * METERS_PER_DEG_LAT,
  };
}

export function toLngLat(origin: LngLat, p: XY): LngLat {
  return {
    lng: origin.lng + p.x / metersPerDegLng(origin.lat),
    lat: origin.lat + p.y / METERS_PER_DEG_LAT,
  };
}

export function dist(a: XY, b: XY): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Heading degrees: 0 = north, clockwise, matching MapLibre bearing. */
export function headingToVec(headingDeg: number): XY {
  const r = (headingDeg * Math.PI) / 180;
  return { x: Math.sin(r), y: Math.cos(r) };
}

export function vecToHeading(v: XY): number {
  return (Math.atan2(v.x, v.y) * 180) / Math.PI;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpAngleDeg(a: number, b: number, t: number): number {
  const d = ((((b - a) % 360) + 540) % 360) - 180;
  return a + d * t;
}
