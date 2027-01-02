import { describe, expect, it } from "vitest";
import { buildCourse, MODES } from "../game/modes";
import { buildTrack, createLapState, updateLapState } from "../game/track";

describe("Jiali courses on the real OSM network", () => {
  it("exposes free roam, three classic circuits, and a 14-checkpoint run", () => {
    expect(MODES.map((m) => m.id)).toEqual([
      "freeroam",
      "circuit-roundabout",
      "circuit-sugar",
      "circuit-grand",
      "checkpoints14",
    ]);
  });

  it("builds closed classic circuits with sequential checkpoints", () => {
    const track = buildTrack("circuit-roundabout");
    expect(track.nodes.length).toBeGreaterThan(20);
    expect(track.checkpoints.length).toBeGreaterThanOrEqual(6);
    expect(track.lengthM).toBeGreaterThan(400);
    expect(track.laps).toBe(2);
  });

  it("places 14 open-city checkpoints", () => {
    const course = buildCourse("checkpoints14");
    expect(course.checkpoints).toHaveLength(14);
    expect(course.mode.medals?.gold).toBeGreaterThan(0);
    const start = course.start;
    const first = course.checkpoints[0];
    expect(Math.hypot(first.x - start.x, first.y - start.y)).toBeGreaterThanOrEqual(45);
  });

  it("requires checkpoints in order before finishing a circuit", () => {
    const track = buildTrack("circuit-roundabout");
    let lap = createLapState();
    lap = updateLapState(track, lap, track.start);
    expect(lap.finished).toBe(false);
    for (const cp of track.checkpoints) lap = updateLapState(track, lap, cp);
    expect(lap.nextCheckpoint).toBe(track.checkpoints.length + 1);
    lap = updateLapState(track, lap, track.start);
    expect(lap.lap).toBe(2);
  });
});
