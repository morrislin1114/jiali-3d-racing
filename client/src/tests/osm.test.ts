import { describe, expect, it } from "vitest";
import { OSM, OSM_ATTRIBUTION, nearestRoad } from "../world/osm";

describe("baked Jiali OSM network", () => {
  it("includes ODbL attribution and the full district road set", () => {
    expect(OSM.attribution).toBe(OSM_ATTRIBUTION);
    expect(OSM.roads.length).toBeGreaterThan(400);
    expect(OSM.buildings.length).toBeGreaterThan(200);
    const names = new Set(OSM.roads.map((r) => r.n));
    for (const street of ["中山路", "延平路", "光復路", "新生路", "佳東路", "文化路", "和平街", "忠孝路"]) {
      expect(names.has(street), street).toBe(true);
    }
    expect(OSM.roads.some((r) => (r.r || "").split(";").includes("19"))).toBe(true);
  });

  it("detects nearby road names around the roundabout origin", () => {
    const hit = nearestRoad({ x: 0, y: 0 });
    expect(hit).not.toBeNull();
    expect(hit!.distM).toBeLessThan(50);
    expect(hit!.name).toMatch(/中山路|佳里/);
  });
});
