import { describe, expect, it } from "vitest";
import { createStateSender } from "../game/finishSend";
import { sampleGhost } from "../game/ghost";

describe("immediate finish-state send", () => {
  it("sends finished state immediately even inside the 50ms throttle window", () => {
    const sender = createStateSender(50);
    expect(sender.shouldSend(1000, false)).toBe(true);
    expect(sender.shouldSend(1010, false)).toBe(false);
    expect(sender.shouldSend(1011, true)).toBe(true);
    expect(sender.shouldSend(1012, true)).toBe(false);
  });
});

describe("ghost heading wrap", () => {
  it("interpolates heading across ±180 degrees", () => {
    const mid = sampleGhost(
      {
        lapMs: 100,
        totalMs: 100,
        samples: [
          { t: 0, x: 0, y: 0, headingDeg: 170 },
          { t: 100, x: 1, y: 0, headingDeg: -170 },
        ],
      },
      50,
    );
    expect(mid).not.toBeNull();
    expect(Math.abs(mid!.headingDeg)).toBeGreaterThan(170);
  });
});
