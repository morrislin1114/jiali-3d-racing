import { describe, expect, it } from "vitest";
import { createRecorder, loadGhost, sampleGhost, saveGhostIfBest } from "../game/ghost";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe("ghost car recording and playback", () => {
  it("records samples and interpolates playback", () => {
    const rec = createRecorder();
    rec.push(0, 0, 0, 0);
    rec.push(100, 10, 0, 10);
    rec.push(200, 20, 5, 20);
    const ghost = rec.finish(200, 400);
    const mid = sampleGhost(ghost, 150);
    expect(mid).not.toBeNull();
    expect(mid!.x).toBeGreaterThan(10);
    expect(mid!.x).toBeLessThan(20);
  });

  it("saves only a better personal best", () => {
    const storage = memoryStorage();
    const rec = createRecorder();
    rec.push(0, 1, 2, 3);
    const first = rec.finish(1000, 2000);
    expect(saveGhostIfBest(first, storage)).toBe(true);
    const worse = { ...first, totalMs: 2500 };
    expect(saveGhostIfBest(worse, storage)).toBe(false);
    const better = { ...first, totalMs: 1500 };
    expect(saveGhostIfBest(better, storage)).toBe(true);
    expect(loadGhost(storage)?.totalMs).toBe(1500);
  });
});
