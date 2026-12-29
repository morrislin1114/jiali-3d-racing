import { describe, expect, it } from "vitest";
import { buildTrack } from "../game/track";
import {
  buildLightWallPolylines,
  buildLightWallSegments,
  closedLoopCenter,
  segmentsCross,
  wallSegmentIsSafe,
} from "../map/lightWalls";

describe("light-wall ribbons stay on their own side", () => {
  const track = buildTrack();
  const walls = buildLightWallSegments(track);
  const polylines = buildLightWallPolylines(track);
  const center = closedLoopCenter(track);

  it("builds separate left and right segments and closes the loop on the same side", () => {
    expect(walls.left.length).toBeGreaterThan(20);
    expect(walls.right.length).toBeGreaterThan(20);
    expect(walls.closed).toBe(true);
    const leftWrap = walls.left.find(([a, b]) => Math.hypot(a.x - b.x, a.y - b.y) > 0);
    expect(leftWrap).toBeTruthy();
    expect(polylines.left.length).toBeGreaterThan(20);
    expect(polylines.right.length).toBeGreaterThan(20);
  });

  it("never lets a left or right wall segment cross the track centerline", () => {
    const assertClear = (segs: Array<[{ x: number; y: number }, { x: number; y: number }]>) => {
      for (const [a, b] of segs) {
        expect(wallSegmentIsSafe(a, b, center)).toBe(true);
        for (let i = 0; i < center.length - 1; i++) {
          expect(segmentsCross(a, b, center[i], center[i + 1])).toBe(false);
        }
      }
    };
    assertClear(walls.left);
    assertClear(walls.right);
  });

  it("keeps each center segment's left and right walls from crossing", () => {
    const n = Math.min(walls.left.length, walls.right.length);
    for (let i = 0; i < n; i++) {
      const [a, b] = walls.left[i];
      const [c, d] = walls.right[i];
      expect(segmentsCross(a, b, c, d)).toBe(false);
    }
  });
});
