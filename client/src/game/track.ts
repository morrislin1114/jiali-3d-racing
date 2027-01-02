import { dist, headingToVec, vecToHeading, type XY } from "./geo";
import { buildCourse, type BuiltCourse, type ModeId } from "./modes";

export type TrackNode = XY & { s: number; headingDeg: number };

export type Checkpoint = XY & { id: number; radiusM: number; name: string };

export type TrackRuntime = {
  modeId: ModeId;
  widthM: number;
  lengthM: number;
  laps: number;
  nodes: TrackNode[];
  checkpoints: Checkpoint[];
  start: { x: number; y: number; headingDeg: number };
  closed: boolean;
  kind: BuiltCourse["mode"]["kind"];
};

export type LapState = {
  lap: number;
  nextCheckpoint: number;
  finished: boolean;
  lastProgress: number;
};

export function buildTrack(modeId: ModeId = "circuit-roundabout"): TrackRuntime {
  const course = buildCourse(modeId);
  return {
    modeId,
    widthM: course.mode.widthM,
    lengthM: course.lengthM,
    laps: course.mode.laps,
    nodes: course.nodes,
    checkpoints: course.checkpoints,
    start: course.start,
    closed: course.closed,
    kind: course.mode.kind,
  };
}

export function closestOnTrack(
  track: TrackRuntime,
  p: XY,
): { point: XY; distM: number; headingDeg: number; s: number; index: number } {
  if (track.nodes.length < 2) {
    const n = track.nodes[0] ?? { x: 0, y: 0, headingDeg: 0, s: 0 };
    return { point: { x: n.x, y: n.y }, distM: dist(p, n), headingDeg: n.headingDeg, s: 0, index: 0 };
  }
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

export function updateLapState(track: TrackRuntime, state: LapState, pos: XY): LapState {
  if (state.finished || track.kind === "freeroam") return state;
  const next = { ...state };
  const cp = track.checkpoints.find((c) => c.id === next.nextCheckpoint);
  if (cp && dist(pos, cp) <= cp.radiusM) next.nextCheckpoint += 1;
  if (track.nodes.length >= 2) next.lastProgress = closestOnTrack(track, pos).s;
  const allHit = next.nextCheckpoint > track.checkpoints.length;
  if (track.kind === "checkpoints") {
    if (allHit) next.finished = true;
    return next;
  }
  const nearFinish = dist(pos, track.start) <= 22;
  if (allHit && nearFinish) {
    if (next.lap >= track.laps) next.finished = true;
    else {
      next.lap += 1;
      next.nextCheckpoint = 1;
    }
  }
  return next;
}

export function isShortcutAttempt(track: TrackRuntime, state: LapState, pos: XY): boolean {
  if (state.finished || track.kind !== "circuit") return false;
  const cp = track.checkpoints.find((c) => c.id === state.nextCheckpoint);
  if (!cp) return false;
  const here = closestOnTrack(track, pos);
  const cpS = closestOnTrack(track, cp).s;
  return here.s - cpS > 90 && dist(pos, cp) > cp.radiusM + 8;
}

export function resetPose(track: TrackRuntime, pos: XY): { x: number; y: number; headingDeg: number } {
  if (track.nodes.length < 2) {
    return { x: track.start.x, y: track.start.y, headingDeg: track.start.headingDeg };
  }
  const hit = closestOnTrack(track, pos);
  const dir = headingToVec(hit.headingDeg);
  return { x: hit.point.x + dir.x * 0.2, y: hit.point.y + dir.y * 0.2, headingDeg: hit.headingDeg };
}

export function headingAlong(a: XY, b: XY): number {
  return vecToHeading({ x: b.x - a.x, y: b.y - a.y });
}
