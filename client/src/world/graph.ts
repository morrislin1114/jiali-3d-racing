import { dist, type XY } from "../game/geo";
import { decodePoints, nearestRoad, OSM } from "./osm";

type Node = XY & { i: number };

const SNAP_M = 9;
const nodes: Node[] = [];
const adj: Array<Array<{ to: number; w: number }>> = [];

function keyOf(p: XY): string {
  return `${Math.round(p.x * 2)},${Math.round(p.y * 2)}`;
}

function addNode(p: XY): number {
  const i = nodes.length;
  nodes.push({ i, x: p.x, y: p.y });
  adj.push([]);
  return i;
}

function link(a: number, b: number) {
  if (a === b) return;
  const w = dist(nodes[a], nodes[b]);
  if (w < 0.2) return;
  adj[a].push({ to: b, w });
  adj[b].push({ to: a, w });
}

const lookup = new Map<string, number>();

function nodeAt(p: XY): number {
  const k = keyOf(p);
  const hit = lookup.get(k);
  if (hit !== undefined) return hit;
  const i = addNode(p);
  lookup.set(k, i);
  return i;
}

for (const road of OSM.roads) {
  const pts = decodePoints(road.p);
  let prev = -1;
  for (const p of pts) {
    const id = nodeAt(p);
    if (prev >= 0) link(prev, id);
    prev = id;
  }
}

const buckets = new Map<string, number[]>();
const B = 16;
for (const n of nodes) {
  const k = `${Math.floor(n.x / B)},${Math.floor(n.y / B)}`;
  const list = buckets.get(k);
  if (list) list.push(n.i);
  else buckets.set(k, [n.i]);
}

for (const n of nodes) {
  const ix = Math.floor(n.x / B);
  const iy = Math.floor(n.y / B);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const list = buckets.get(`${ix + dx},${iy + dy}`);
      if (!list) continue;
      for (const j of list) {
        if (j <= n.i) continue;
        if (dist(n, nodes[j]) <= SNAP_M) link(n.i, j);
      }
    }
  }
}

function nearestNode(p: XY): number {
  let best = 0;
  let bestD = Infinity;
  const ix = Math.floor(p.x / B);
  const iy = Math.floor(p.y / B);
  for (let r = 0; r <= 8; r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        const list = buckets.get(`${ix + dx},${iy + dy}`);
        if (!list) continue;
        for (const i of list) {
          const d = dist(p, nodes[i]);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
      }
    }
    if (bestD < 40) break;
  }
  return best;
}

function dijkstra(start: number, goal: number): number[] {
  const distN = new Float64Array(nodes.length);
  distN.fill(Infinity);
  const prev = new Int32Array(nodes.length);
  prev.fill(-1);
  distN[start] = 0;
  const used = new Uint8Array(nodes.length);
  const heap: Array<{ i: number; d: number }> = [{ i: start, d: 0 }];
  const push = (i: number, d: number) => {
    heap.push({ i, d });
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p].d <= heap[k].d) break;
      [heap[p], heap[k]] = [heap[k], heap[p]];
      k = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      while (true) {
        let s = k;
        const l = k * 2 + 1;
        const r = l + 1;
        if (l < heap.length && heap[l].d < heap[s].d) s = l;
        if (r < heap.length && heap[r].d < heap[s].d) s = r;
        if (s === k) break;
        [heap[s], heap[k]] = [heap[k], heap[s]];
        k = s;
      }
    }
    return top;
  };
  while (heap.length) {
    const cur = pop();
    if (!cur || used[cur.i]) continue;
    used[cur.i] = 1;
    if (cur.i === goal) break;
    for (const e of adj[cur.i]) {
      const nd = cur.d + e.w;
      if (nd < distN[e.to]) {
        distN[e.to] = nd;
        prev[e.to] = cur.i;
        push(e.to, nd);
      }
    }
  }
  if (!Number.isFinite(distN[goal])) return [];
  const path: number[] = [];
  for (let i = goal; i >= 0; i = prev[i]) {
    path.push(i);
    if (i === start) break;
  }
  path.reverse();
  return path[0] === start ? path : [];
}

export function routeAlongRoads(waypoints: XY[]): XY[] {
  if (waypoints.length === 0) return [];
  const snapped = waypoints.map((p) => nearestRoad(p)?.point ?? p);
  const out: XY[] = [];
  for (let i = 0; i < snapped.length - 1; i++) {
    const a = nearestNode(snapped[i]);
    const b = nearestNode(snapped[i + 1]);
    const ids = dijkstra(a, b);
    const segment = ids.length ? ids.map((id) => ({ x: nodes[id].x, y: nodes[id].y })) : [snapped[i], snapped[i + 1]];
    for (const p of segment) {
      if (!out.length || dist(out[out.length - 1], p) > 1.2) out.push(p);
    }
  }
  return out;
}

export function densifyPath(points: XY[], step = 10): XY[] {
  if (points.length < 2) return points.slice();
  const out: XY[] = [points[0]];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const d = dist(a, b);
    const n = Math.max(1, Math.round(d / step));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out;
}

export function pathLength(points: XY[]): number {
  let s = 0;
  for (let i = 1; i < points.length; i++) s += dist(points[i - 1], points[i]);
  return s;
}

export function closeLoop(points: XY[]): XY[] {
  if (points.length < 2) return points;
  const a = points[0];
  const b = points[points.length - 1];
  if (dist(a, b) > 2) return [...points, { ...a }];
  const copy = points.slice();
  copy[copy.length - 1] = { ...a };
  return copy;
}
