import { lerp, lerpAngleDeg } from "./geo";

export type NetPose = {
  id: string;
  x: number;
  y: number;
  headingDeg: number;
  speed: number;
  t: number;
};

export function interpolatePose(a: NetPose, b: NetPose, now: number): NetPose {
  const span = Math.max(1, b.t - a.t);
  const u = Math.max(0, Math.min(1, (now - a.t) / span));
  return {
    id: b.id,
    x: lerp(a.x, b.x, u),
    y: lerp(a.y, b.y, u),
    headingDeg: lerpAngleDeg(a.headingDeg, b.headingDeg, u),
    speed: lerp(a.speed, b.speed, u),
    t: now,
  };
}

export class SnapshotBuffer {
  private buf = new Map<string, NetPose[]>();

  push(pose: NetPose) {
    const list = this.buf.get(pose.id) ?? [];
    list.push(pose);
    while (list.length > 8) list.shift();
    this.buf.set(pose.id, list);
  }

  sample(id: string, renderTime: number): NetPose | null {
    const list = this.buf.get(id);
    if (!list?.length) return null;
    if (list.length === 1) return list[0];
    for (let i = 1; i < list.length; i++) {
      if (list[i].t >= renderTime) return interpolatePose(list[i - 1], list[i], renderTime);
    }
    return list[list.length - 1];
  }
}
