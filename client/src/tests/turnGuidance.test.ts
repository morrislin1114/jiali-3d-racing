import { describe, expect, it } from "vitest";
import { buildTrack } from "../game/track";
import { computeRallyCallout, detectMajorCorners, RALLY_LOOKAHEAD_M } from "../game/turnGuidance";

describe("120m pre-turn rally callouts", () => {
  it("looks 120 meters ahead on a classic circuit", () => {
    expect(RALLY_LOOKAHEAD_M).toBe(120);
    const track = buildTrack("circuit-roundabout");
    const corners = detectMajorCorners(track);
    expect(track.nodes.length).toBeGreaterThan(10);
    if (corners.length) {
      const near = computeRallyCallout(track, corners[0].s - 45, corners);
      expect(near?.visible).toBe(true);
    }
  });
});
