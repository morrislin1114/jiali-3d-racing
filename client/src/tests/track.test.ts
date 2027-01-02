import { describe, expect, it } from "vitest";
import { buildCourse, MODES } from "../game/modes";
import { headingToVec } from "../game/geo";
import { createCar, emptyControls, stepCar } from "../game/physics";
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
    const fwd = headingToVec(start.headingDeg);
    const toCp = { x: first.x - start.x, y: first.y - start.y };
    expect(fwd.x * toCp.x + fwd.y * toCp.y).toBeGreaterThan(0);
  });

  it("advances the 14-checkpoint counter when driving straight from spawn", () => {
    const track = buildTrack("checkpoints14");
    let car = createCar(track);
    let lap = createLapState();
    const go = { ...emptyControls(), throttle: 1 };
    for (let i = 0; i < 220; i++) {
      car = stepCar(track, car, go, 0.05);
      lap = updateLapState(track, lap, car);
      if (lap.nextCheckpoint >= 2) break;
    }
    expect(lap.nextCheckpoint).toBeGreaterThanOrEqual(2);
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
