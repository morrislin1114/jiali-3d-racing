import type { TrackRuntime } from "./track";

export const RALLY_LOOKAHEAD_M = 120;
export const RALLY_FADE_M = 18;
export const CENTERLINE_COLORS = {
  straight: "#00e5ff",
  medium: "#ffb300",
  sharp: "#ff3d00",
} as const;

export type TurnDirection = "left" | "right";
export type TurnSeverity = "medium" | "sharp";
export type CurvatureBand = "straight" | "medium" | "sharp";

export type MajorCorner = {
  id: number;
  index: number;
  s: number;
  endS: number;
  headingDeg: number;
  direction: TurnDirection;
  severity: TurnSeverity;
  headingDelta: number;
};

export type RallyCallout = {
  visible: boolean;
  opacity: number;
  direction: TurnDirection;
  severity: TurnSeverity;
  distanceM: number;
  icon: "↰" | "↱";
  label: string;
  text: string;
  color: string;
  cornerId: number;
};

export function wrapTrackS(s: number, lengthM: number): number {
  if (lengthM <= 0) return 0;
  return ((s % lengthM) + lengthM) % lengthM;
}

export function signedHeadingDelta(fromDeg: number, toDeg: number): number {
  return ((((toDeg - fromDeg) % 360) + 540) % 360) - 180;
}

export function curvatureBand(absDeltaDeg: number): CurvatureBand {
  if (absDeltaDeg >= 52) return "sharp";
  if (absDeltaDeg >= 26) return "medium";
  return "straight";
}

export function curvatureColor(band: CurvatureBand): string {
  return CENTERLINE_COLORS[band];
}

function nodeAtS(track: TrackRuntime, s: number) {
  const length = track.lengthM || track.nodes[track.nodes.length - 1]?.s || 1;
  const target = wrapTrackS(s, length);
  const nodes = track.nodes;
  for (let i = 0; i < nodes.length - 1; i++) {
    if (target >= nodes[i].s && target <= nodes[i + 1].s) return nodes[i];
  }
  return nodes[nodes.length - 1];
}

export function headingDeltaAhead(track: TrackRuntime, s: number, windowM = 32): number {
  if (track.nodes.length < 2) return 0;
  const a = nodeAtS(track, s);
  const b = nodeAtS(track, s + windowM);
  return signedHeadingDelta(a.headingDeg, b.headingDeg);
}

export function upcomingCurvature(track: TrackRuntime, s: number, lookAheadM = 36): CurvatureBand {
  let peak = 0;
  for (let d = 0; d <= lookAheadM; d += 8) {
    peak = Math.max(peak, Math.abs(headingDeltaAhead(track, s + d, 28)));
  }
  return curvatureBand(peak);
}

export function detectMajorCorners(track: TrackRuntime): MajorCorner[] {
  const nodes = track.nodes;
  if (nodes.length < 4) return [];
  const flags: Array<{ turning: boolean; delta: number }> = nodes.map((n) => {
    const delta = headingDeltaAhead(track, n.s, 30);
    return { turning: Math.abs(delta) >= 26, delta };
  });

  const corners: MajorCorner[] = [];
  let i = 0;
  while (i < nodes.length) {
    if (!flags[i].turning) {
      i += 1;
      continue;
    }
    const start = i;
    let peak = flags[i].delta;
    while (i < nodes.length && flags[i].turning) {
      if (Math.abs(flags[i].delta) > Math.abs(peak)) peak = flags[i].delta;
      i += 1;
    }
    const end = Math.max(start, i - 1);
    const startNode = nodes[start];
    const endNode = nodes[end];
    const span = Math.max(8, endNode.s - startNode.s);
    if (span < 10 && Math.abs(peak) < 40) continue;
    const direction: TurnDirection = peak >= 0 ? "right" : "left";
    const severity: TurnSeverity = Math.abs(peak) >= 52 || span >= 42 ? "sharp" : "medium";
    const last = corners[corners.length - 1];
    if (last && startNode.s - last.endS < 28) {
      last.endS = endNode.s;
      if (Math.abs(peak) > Math.abs(last.headingDelta)) {
        last.headingDelta = peak;
        last.direction = direction;
        last.severity = severity;
        last.index = start;
        last.headingDeg = startNode.headingDeg;
      }
      continue;
    }
    corners.push({
      id: corners.length + 1,
      index: start,
      s: startNode.s,
      endS: Math.max(endNode.s, startNode.s + 12),
      headingDeg: startNode.headingDeg,
      direction,
      severity,
      headingDelta: peak,
    });
  }
  return corners;
}

function cornerLabel(direction: TurnDirection, severity: TurnSeverity): string {
  if (severity === "sharp") return direction === "left" ? "急左彎" : "急右彎";
  return direction === "left" ? "左彎" : "右彎";
}

export function rallyCalloutColor(severity: TurnSeverity): string {
  return severity === "sharp" ? CENTERLINE_COLORS.sharp : CENTERLINE_COLORS.medium;
}

export function computeRallyCallout(
  track: TrackRuntime,
  carS: number,
  corners: MajorCorner[] = detectMajorCorners(track),
): RallyCallout | null {
  if (track.kind === "freeroam" || track.nodes.length < 2) return null;
  const length = track.lengthM || 1;
  const s = wrapTrackS(carS, length);
  let best: RallyCallout | null = null;
  let bestScore = Infinity;

  for (const corner of corners) {
    let ahead = corner.s - s;
    if (ahead < -((corner.endS - corner.s) + RALLY_FADE_M)) ahead += length;
    const inCorner = s >= corner.s && s <= corner.endS;
    const approaching = ahead >= 0 && ahead <= RALLY_LOOKAHEAD_M;
    const clearing = s > corner.endS && s <= corner.endS + RALLY_FADE_M;
    if (!inCorner && !approaching && !clearing) continue;

    const distanceM = inCorner || clearing ? 0 : Math.max(0, ahead);
    let opacity = 1;
    if (clearing) opacity = Math.max(0, 1 - (s - corner.endS) / RALLY_FADE_M);
    else if (approaching) opacity = Math.min(1, 0.35 + (1 - ahead / RALLY_LOOKAHEAD_M) * 0.65);
    if (opacity <= 0.04) continue;

    const icon: "↰" | "↱" = corner.direction === "left" ? "↰" : "↱";
    const label = cornerLabel(corner.direction, corner.severity);
    const meters = Math.round(distanceM);
    const candidate: RallyCallout = {
      visible: true,
      opacity,
      direction: corner.direction,
      severity: corner.severity,
      distanceM: meters,
      icon,
      label,
      text: `${icon} ${label} ${meters}m`,
      color: rallyCalloutColor(corner.severity),
      cornerId: corner.id,
    };
    const score = approaching ? ahead : inCorner ? 0 : 100 + (s - corner.endS);
    if (score < bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}
