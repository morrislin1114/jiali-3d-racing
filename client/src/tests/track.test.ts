import { describe, expect, it } from "vitest";
import {
  buildTrack,
  createLapState,
  isShortcutAttempt,
  updateLapState,
} from "../game/track";

describe("track checkpoint and lap logic", () => {
  const track = buildTrack();

  it("builds a closed original circuit with sequential checkpoints", () => {
    expect(track.nodes.length).toBeGreaterThan(20);
    expect(track.checkpoints.length).toBeGreaterThanOrEqual(6);
    expect(track.lengthM).toBeGreaterThan(1500);
    expect(track.laps).toBe(2);
  });

  it("requires checkpoints in order and blocks shortcut finishes", () => {
    let lap = createLapState();
    const finish = { x: track.start.x, y: track.start.y };
    lap = updateLapState(track, lap, finish);
    expect(lap.lap).toBe(1);
    expect(lap.finished).toBe(false);

    const late = track.checkpoints[track.checkpoints.length - 1];
    expect(isShortcutAttempt(track, lap, late)).toBe(true);

    for (const cp of track.checkpoints) {
      lap = updateLapState(track, lap, cp);
    }
    expect(lap.nextCheckpoint).toBe(track.checkpoints.length + 1);
    lap = updateLapState(track, lap, finish);
    expect(lap.lap).toBe(2);
    expect(lap.nextCheckpoint).toBe(1);

    for (const cp of track.checkpoints) {
      lap = updateLapState(track, lap, cp);
    }
    lap = updateLapState(track, lap, finish);
    expect(lap.finished).toBe(true);
  });
});
