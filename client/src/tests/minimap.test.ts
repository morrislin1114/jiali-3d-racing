import { describe, expect, it } from "vitest";
import { buildTrack } from "../game/track";
import { computeMinimapProjection, projectMinimapPoint } from "../ui/minimap";

describe("minimap projection centering", () => {
  it("centers the Jiali track bounding box horizontally and vertically", () => {
    const track = buildTrack();
    const width = 132;
    const height = 132;
    const proj = computeMinimapProjection(track.nodes, width, height, 10);

    const corners = [
      projectMinimapPoint(proj, proj.minX, proj.minY),
      projectMinimapPoint(proj, proj.minX, proj.maxY),
      projectMinimapPoint(proj, proj.maxX, proj.minY),
      projectMinimapPoint(proj, proj.maxX, proj.maxY),
    ];
    const xs = corners.map((p) => p.x);
    const ys = corners.map((p) => p.y);
    const boxMinX = Math.min(...xs);
    const boxMaxX = Math.max(...xs);
    const boxMinY = Math.min(...ys);
    const boxMaxY = Math.max(...ys);
    const centerX = (boxMinX + boxMaxX) / 2;
    const centerY = (boxMinY + boxMaxY) / 2;

    expect(centerX).toBeCloseTo(width / 2, 5);
    expect(centerY).toBeCloseTo(height / 2, 5);
    expect(boxMinX).toBeGreaterThanOrEqual(proj.pad - 0.001);
    expect(boxMaxX).toBeLessThanOrEqual(width - proj.pad + 0.001);
    expect(boxMinY).toBeGreaterThanOrEqual(proj.pad - 0.001);
    expect(boxMaxY).toBeLessThanOrEqual(height - proj.pad + 0.001);
    expect(proj.offsetX).toBeCloseTo((width - proj.spanX * proj.scale) / 2, 8);
    expect(proj.offsetY).toBeCloseTo((height - proj.spanY * proj.scale) / 2, 8);
  });

  it("keeps aspect ratio while centering a tall circuit", () => {
    const nodes = [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 40, y: 120 },
      { x: 0, y: 120 },
    ];
    const proj = computeMinimapProjection(nodes, 100, 100, 10);
    const a = projectMinimapPoint(proj, 0, 0);
    const b = projectMinimapPoint(proj, 40, 120);
    const drawnW = Math.abs(b.x - a.x);
    const drawnH = Math.abs(b.y - a.y);
    expect(drawnW / drawnH).toBeCloseTo(40 / 120, 5);
    expect((a.x + b.x) / 2).toBeCloseTo(50, 5);
    expect((a.y + b.y) / 2).toBeCloseTo(50, 5);
  });
});
