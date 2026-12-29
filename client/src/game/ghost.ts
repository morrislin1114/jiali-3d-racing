import { lerpAngleDeg } from "./geo";

export type GhostSample = {
  t: number;
  x: number;
  y: number;
  headingDeg: number;
};

export type GhostRecord = {
  lapMs: number;
  totalMs: number;
  samples: GhostSample[];
};

const KEY = "jiali-ghost-v1";

export function createRecorder() {
  const samples: GhostSample[] = [];
  let last = -1;
  return {
    push(t: number, x: number, y: number, headingDeg: number) {
      if (t - last < 50 && samples.length) return;
      samples.push({ t, x, y, headingDeg });
      last = t;
    },
    finish(lapMs: number, totalMs: number): GhostRecord {
      return { lapMs, totalMs, samples: samples.slice() };
    },
  };
}

export function sampleGhost(record: GhostRecord, t: number): GhostSample | null {
  const s = record.samples;
  if (!s.length) return null;
  if (t <= s[0].t) return s[0];
  if (t >= s[s.length - 1].t) return s[s.length - 1];
  let i = 1;
  while (i < s.length && s[i].t < t) i++;
  const a = s[i - 1];
  const b = s[i];
  const u = (t - a.t) / Math.max(1, b.t - a.t);
  return {
    t,
    x: a.x + (b.x - a.x) * u,
    y: a.y + (b.y - a.y) * u,
    headingDeg: lerpAngleDeg(a.headingDeg, b.headingDeg, u),
  };
}

export function loadGhost(storage: Pick<Storage, "getItem"> = localStorage): GhostRecord | null {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GhostRecord;
    if (!parsed?.samples?.length || typeof parsed.totalMs !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveGhostIfBest(
  record: GhostRecord,
  storage: Pick<Storage, "getItem" | "setItem"> = localStorage,
): boolean {
  const prev = loadGhost(storage);
  if (prev && prev.totalMs <= record.totalMs) return false;
  storage.setItem(KEY, JSON.stringify(record));
  return true;
}

export const GHOST_STORAGE_KEY = KEY;
