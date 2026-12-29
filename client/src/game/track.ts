import { TRACK } from "./trackData";
import {
  dist,
  headingToVec,
  toLocal,
  vecToHeading,
  type LngLat,
  type XY,
} from "./geo";

export type TrackNode = XY & { lng: number; lat: number; s: number; headingDeg: number };

export type Checkpoint = {
  id: number;
  x: number;
  y: number;
  lng: number;
  lat: number;
  radiusM: number;
};

export type TrackRuntime = {
  origin: LngLat;
  widthM: number;
  lengthM: number;
  laps: number;
  nodes: TrackNode[];
  checkpoints: Checkpoint[];
  start: { x: number; y: number; headingDeg: number; lng: number; lat: number };
};

export type LapState = {
  lap: number;
  nextCheckpoint: number;
  finished: boolean;
  lastProgress: number;
};

export function buildTrack(): TrackRuntime {
  const origin = { lng: TRACK.origin.lng, lat: TRACK.origin.lat };
  const nodes: TrackNode[] = [];
  let s = 0;
  for (let i = 0; i < TRACK.nodes.length; i++) {
    const lng = TRACK.nodes[i][0];
    const lat = TRACK.nodes[i][1];
    const xy = toLocal(origin, { lng, lat });
    if (i > 0) s += dist(nodes[i - 1], xy);
    const last = i === TRACK.nodes.length - 1;
    const closed =
      last &&
      TRACK.nodes[0][0] === lng &&
      TRACK.nodes[0][1] === lat &&
      TRACK.nodes.length > 2;
    const next = closed ? TRACK.nodes[1] : TRACK.nodes[Math.min(i + 1, TRACK.nodes.length - 1)];
    const nxy = toLocal(origin, { lng: next[0], lat: next[1] });
    const headingDeg = last && !closed && nodes.length
      ? nodes[nodes.length - 1].headingDeg
      : vecToHeading({ x: nxy.x - xy.x, y: nxy.y - xy.y });
    nodes.push({ ...xy, lng, lat, s, headingDeg });
  }
  const checkpoints = TRACK.checkpoints.map((cp) => {
    const xy = toLocal(origin, { lng: cp.lng, lat: cp.lat });
    return { id: cp.id, ...xy, lng: cp.lng, lat: cp.lat, radiusM: cp.radiusM };
  });
  const startXY = toLocal(origin, { lng: TRACK.start.lng, lat: TRACK.start.lat });
  return {
    origin,
    widthM: TRACK.widthM,
    lengthM: TRACK.lengthM,
    laps: TRACK.laps,
    nodes,
    checkpoints,
    start: {
      ...startXY,
      headingDeg: TRACK.start.headingDeg,
      lng: TRACK.start.lng,
      lat: TRACK.start.lat,
    },
  };
}

export function closestOnTrack(track: TrackRuntime, p: XY): {
  point: XY;
  distM: number;
  headingDeg: number;
  s: number;
  index: number;
} {
  let best = {
    point: { x: track.nodes[0].x, y: track.nodes[0].y },
    distM: Infinity,
    headingDeg: track.nodes[0].headingDeg,
    s: 0,
    index: 0,
  };
  for (let i = 0; i < track.nodes.length - 1; i++) {
    const a = track.nodes[i];
    const b = track.nodes[i + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const len2 = abx * abx + aby * aby || 1;
    let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2;
    t = Math.max(0, Math.min(1, t));
    const q = { x: a.x + abx * t, y: a.y + aby * t };
    const d = dist(p, q);
    if (d < best.distM) {
      best = {
        point: q,
        distM: d,
        headingDeg: a.headingDeg,
        s: a.s + Math.sqrt(len2) * t,
        index: i,
      };
    }
  }
  return best;
}

export function createLapState(): LapState {
  return { lap: 1, nextCheckpoint: 1, finished: false, lastProgress: 0 };
}

export function updateLapState(
  track: TrackRuntime,
  state: LapState,
  pos: XY,
): LapState {
  if (state.finished) return state;
  const next = { ...state };
  const cp = track.checkpoints.find((c) => c.id === next.nextCheckpoint);
  if (cp && dist(pos, cp) <= cp.radiusM) {
    next.nextCheckpoint += 1;
  }
  const onTrack = closestOnTrack(track, pos);
  next.lastProgress = onTrack.s;
  const allHit = next.nextCheckpoint > track.checkpoints.length;
  const nearFinish = dist(pos, track.start) <= 20;
  if (allHit && nearFinish) {
    if (next.lap >= track.laps) {
      next.finished = true;
    } else {
      next.lap += 1;
      next.nextCheckpoint = 1;
    }
  }
  return next;
}

/** True when a racer tries to cut far ahead of the next required checkpoint. */
export function isShortcutAttempt(track: TrackRuntime, state: LapState, pos: XY): boolean {
  if (state.finished) return false;
  const cp = track.checkpoints.find((c) => c.id === state.nextCheckpoint);
  if (!cp) return false;
  const here = closestOnTrack(track, pos);
  const cpS = closestOnTrack(track, cp).s;
  const ahead = here.s - cpS;
  return ahead > 80 && dist(pos, cp) > cp.radiusM + 8;
}

export function resetPose(track: TrackRuntime, pos: XY): { x: number; y: number; headingDeg: number } {
  const hit = closestOnTrack(track, pos);
  const dir = headingToVec(hit.headingDeg);
  return {
    x: hit.point.x + dir.x * 0.2,
    y: hit.point.y + dir.y * 0.2,
    headingDeg: hit.headingDeg,
  };
}

export { TRACK };
