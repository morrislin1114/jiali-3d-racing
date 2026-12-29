import type { TrackNode, TrackRuntime } from "../game/track";

export type WallPoint = { x: number; y: number };

export type LightWallPolylines = {
  left: WallPoint[];
  right: WallPoint[];
  closed: boolean;
};

const MAX_WALL_SEGMENT_M = 32;

function dist(a: WallPoint, b: WallPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function almostSame(a: WallPoint, b: WallPoint, eps = 0.05): boolean {
  return dist(a, b) <= eps;
}

function uniqueLoopNodes(nodes: TrackNode[]): { pts: TrackNode[]; closed: boolean } {
  if (nodes.length >= 2 && almostSame(nodes[0], nodes[nodes.length - 1])) {
    return { pts: nodes.slice(0, -1), closed: true };
  }
  return { pts: nodes.slice(), closed: false };
}

function unitOrHeading(dx: number, dy: number, headingDeg: number): WallPoint {
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) {
    const r = (headingDeg * Math.PI) / 180;
    return { x: Math.sin(r), y: Math.cos(r) };
  }
  return { x: dx / len, y: dy / len };
}

function sideNormal(tangent: WallPoint, side: 1 | -1): WallPoint {
  // side +1 = left of travel, -1 = right. Heading north => left is west (-x).
  return { x: -tangent.y * side, y: tangent.x * side };
}

function offsetPoint(p: WallPoint, tangent: WallPoint, side: 1 | -1, half: number): WallPoint {
  const n = sideNormal(tangent, side);
  return { x: p.x + n.x * half, y: p.y + n.y * half };
}

export function buildLightWallSegments(
  track: TrackRuntime,
  outsetM = 0.55,
): { left: Array<[WallPoint, WallPoint]>; right: Array<[WallPoint, WallPoint]>; closed: boolean } {
  const { pts, closed } = uniqueLoopNodes(track.nodes);
  const half = track.widthM / 2 + outsetM;
  const left: Array<[WallPoint, WallPoint]> = [];
  const right: Array<[WallPoint, WallPoint]> = [];
  const count = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const tangent = unitOrHeading(b.x - a.x, b.y - a.y, a.headingDeg);
    const leftSeg: [WallPoint, WallPoint] = [offsetPoint(a, tangent, 1, half), offsetPoint(b, tangent, 1, half)];
    const rightSeg: [WallPoint, WallPoint] = [offsetPoint(a, tangent, -1, half), offsetPoint(b, tangent, -1, half)];
    left.push(leftSeg);
    right.push(rightSeg);
  }
  const center = closedLoopCenter(track);
  return {
    left: left.filter(([a, b]) => wallSegmentIsSafe(a, b, center)),
    right: right.filter(([a, b]) => wallSegmentIsSafe(a, b, center)),
    closed,
  };
}

export function buildLightWallPolylines(track: TrackRuntime, outsetM = 0.55): LightWallPolylines {
  const segs = buildLightWallSegments(track, outsetM);
  const left: WallPoint[] = [];
  const right: WallPoint[] = [];
  for (const [a, b] of segs.left) {
    if (!left.length) left.push(a);
    left.push(b);
  }
  for (const [a, b] of segs.right) {
    if (!right.length) right.push(a);
    right.push(b);
  }
  return { left, right, closed: segs.closed };
}

function orient(a: WallPoint, b: WallPoint, c: WallPoint): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

export function segmentsCross(a: WallPoint, b: WallPoint, c: WallPoint, d: WallPoint): boolean {
  const d1 = orient(a, b, c);
  const d2 = orient(a, b, d);
  const d3 = orient(c, d, a);
  const d4 = orient(c, d, b);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

export function wallSegmentIsSafe(
  a: WallPoint,
  b: WallPoint,
  center: TrackNode[],
): boolean {
  const len = dist(a, b);
  if (len < 0.05 || len > MAX_WALL_SEGMENT_M) return false;
  for (let i = 0; i < center.length - 1; i++) {
    if (segmentsCross(a, b, center[i], center[i + 1])) return false;
  }
  if (center.length >= 2 && almostSame(center[0], center[center.length - 1])) {
    if (segmentsCross(a, b, center[center.length - 1], center[0])) return false;
  }
  return true;
}

export function iterateSafeWallSegments(
  polyline: WallPoint[],
  center: TrackNode[],
): Array<[WallPoint, WallPoint]> {
  const segs: Array<[WallPoint, WallPoint]> = [];
  for (let i = 0; i < polyline.length - 1; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];
    if (wallSegmentIsSafe(a, b, center)) segs.push([a, b]);
  }
  return segs;
}

export function closedLoopCenter(track: TrackRuntime): TrackNode[] {
  const nodes = track.nodes;
  if (nodes.length >= 2 && almostSame(nodes[0], nodes[nodes.length - 1])) {
    return [...nodes.slice(0, -1), nodes[0]];
  }
  return nodes;
}
