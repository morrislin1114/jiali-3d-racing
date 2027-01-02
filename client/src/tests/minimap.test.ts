import { describe, expect, it } from "vitest";
import { computeMinimapProjection, projectMinimapPoint } from "../ui/minimap";

describe("minimap projection centering", () => {
  it("centers a bounding box horizontally and vertically", () => {
    const nodes = [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 40, y: 120 },
      { x: 0, y: 120 },
    ];
    const proj = computeMinimapProjection(nodes, 100, 100, 10);
    const a = projectMinimapPoint(proj, 0, 0);
    const b = projectMinimapPoint(proj, 40, 120);
    expect(Math.abs(b.x - a.x) / Math.abs(b.y - a.y)).toBeCloseTo(40 / 120, 5);
    expect((a.x + b.x) / 2).toBeCloseTo(50, 5);
    expect((a.y + b.y) / 2).toBeCloseTo(50, 5);
  });
});
