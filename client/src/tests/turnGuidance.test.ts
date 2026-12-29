import { describe, expect, it } from "vitest";
import { buildTrack } from "../game/track";
import {
  CENTERLINE_COLORS,
  RALLY_LOOKAHEAD_M,
  computeRallyCallout,
  curvatureBand,
  detectMajorCorners,
  upcomingCurvature,
} from "../game/turnGuidance";

describe("turn curvature and rally lookahead", () => {
  const track = buildTrack();
  const corners = detectMajorCorners(track);

  it("detects left/right medium and sharp corners on the Jiali circuit", () => {
    expect(corners.length).toBeGreaterThanOrEqual(4);
    expect(corners.some((c) => c.direction === "left")).toBe(true);
    expect(corners.some((c) => c.direction === "right")).toBe(true);
    expect(corners.some((c) => c.severity === "medium" || c.severity === "sharp")).toBe(true);
    expect(curvatureBand(10)).toBe("straight");
    expect(curvatureBand(30)).toBe("medium");
    expect(curvatureBand(60)).toBe("sharp");
    expect(CENTERLINE_COLORS.straight).toBe("#00e5ff");
    expect(CENTERLINE_COLORS.medium).toBe("#ffb300");
    expect(CENTERLINE_COLORS.sharp).toBe("#ff3d00");
  });

  it("shows a rally callout inside the 60m window and counts down distance", () => {
    const corner = corners[0];
    const far = computeRallyCallout(track, corner.s - (RALLY_LOOKAHEAD_M + 25), corners);
    expect(far).toBeNull();

    const near = computeRallyCallout(track, corner.s - 45, corners);
    expect(near).not.toBeNull();
    expect(near?.visible).toBe(true);
    expect(near?.direction).toBe(corner.direction);
    expect(near?.severity).toBe(corner.severity);
    expect(near?.distanceM).toBeGreaterThan(30);
    expect(near?.distanceM).toBeLessThanOrEqual(50);
    expect(near?.text).toMatch(corner.direction === "left" ? /左彎/ : /右彎/);
    expect(near?.icon).toBe(corner.direction === "left" ? "↰" : "↱");

    const closer = computeRallyCallout(track, corner.s - 25, corners);
    expect(closer?.distanceM).toBeLessThan(near!.distanceM);
  });

  it("fades out after the corner is cleared", () => {
    const corner = corners[0];
    const inside = computeRallyCallout(track, (corner.s + corner.endS) / 2, corners);
    expect(inside?.visible).toBe(true);
    const fading = computeRallyCallout(track, corner.endS + 8, corners);
    expect(fading?.opacity ?? 0).toBeGreaterThan(0);
    expect(fading?.opacity ?? 1).toBeLessThan(1);
    const cleared = computeRallyCallout(track, corner.endS + 24, corners);
    if (cleared && cleared.cornerId === corner.id) {
      expect(cleared.visible).toBe(false);
    } else {
      expect(cleared?.cornerId === corner.id).toBeFalsy();
    }
  });

  it("colors upcoming curvature from the local track window", () => {
    const startBand = upcomingCurvature(track, 0, 36);
    expect(["straight", "medium", "sharp"]).toContain(startBand);
    const cornerBand = upcomingCurvature(track, Math.max(0, corners[0].s - 10), 36);
    expect(cornerBand === "medium" || cornerBand === "sharp").toBe(true);
  });
});
