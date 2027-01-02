import { describe, expect, it } from "vitest";
import { THEMES } from "../scene/themes";

describe("design officer palettes", () => {
  it("locks Tainan Golden Sunset lighting values", () => {
    const t = THEMES.sunset;
    expect(t.skyTop).toBe("#2B4C7E");
    expect(t.skyMid).toBe("#D97B54");
    expect(t.skyBottom).toBe("#FFD18C");
    expect(t.keyColor).toBe("#FFB86B");
    expect(t.keyIntensity).toBe(2.4);
    expect(t.fogColor).toBe(0xe8b282);
    expect(t.fogDensity).toBe(0.0018);
    expect(t.exposure).toBe(1.08);
    expect(t.asphalt).toBe("#343840");
    expect(t.yellowLine).toBe("#F5B731");
  });

  it("locks Taiwan Neon Night lighting values", () => {
    const t = THEMES.night;
    expect(t.skyTop).toBe("#090D1A");
    expect(t.keyColor).toBe("#8BB8FF");
    expect(t.fogDensity).toBe(0.0024);
    expect(t.exposure).toBe(1.15);
    expect(t.asphalt).toBe("#1D212B");
    expect(t.asphaltRoughness).toBe(0.42);
    expect(t.streetlightHalo).toBe("#FFB454");
  });
});
