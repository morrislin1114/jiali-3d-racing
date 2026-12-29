import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { clearSceneFog, disableMaterialFog, isPowerOfTwo } from "../map/webglSafe";

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function readSrc(rel: string) {
  return readFileSync(resolve(SRC, rel), "utf8");
}

describe("zero Three.js scene fog", () => {
  it("never constructs THREE.Fog or FogExp2 and keeps scene.fog null", () => {
    const files = [
      "map/threeLayer.ts",
      "map/lighting.ts",
      "map/models.ts",
      "map/streetscape.ts",
      "map/webglSafe.ts",
      "map/createMap.ts",
      "map/trackGuidance.ts",
      "map/basemapManager.ts",
      "map/lightWalls.ts",
    ];
    for (const file of files) {
      const src = readSrc(file);
      expect(src, file).not.toMatch(/new\s+THREE\.Fog(?:Exp2)?\s*\(/);
      expect(src, file).not.toMatch(/scene\.fog\s*=\s*new\s+/);
    }
    const layer = readSrc("map/threeLayer.ts");
    expect(layer).toMatch(/clearSceneFog\(this\.scene\)/);
    expect(layer).toMatch(/resetState\(\);\s*this\.renderer\.render\(this\.scene, this\.camera\);\s*this\.renderer\.resetState\(\);/s);
    expect(readSrc("map/webglSafe.ts")).toMatch(/scene\.fog\s*=\s*null/);
    expect(readSrc("map/models.ts")).toMatch(/fog:\s*false/);
    expect(readSrc("map/streetscape.ts")).toMatch(/fog:\s*false/);
    expect(readSrc("map/streetscape.ts")).toMatch(/configureCanvasTexture/);
    expect(readSrc("map/trackGuidance.ts")).toMatch(/fog:\s*false/);
    expect(readSrc("map/trackGuidance.ts")).toMatch(/configureCanvasTexture/);
    expect(readSrc("map/trackGuidance.ts")).toMatch(/canvas\.width = 256/);
    expect(readSrc("map/trackGuidance.ts")).toMatch(/canvas\.height = 256/);
  });

  it("clears fog on a live Three.js scene and disables material fog", () => {
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xb9d8ef, 70, 380);
    clearSceneFog(scene);
    expect(scene.fog).toBeNull();

    const mat = new THREE.MeshStandardMaterial({ color: 0x2c3036, fog: true });
    disableMaterialFog(mat);
    expect(mat.fog).toBe(false);
  });

  it("accepts only power-of-two canvas texture sizes", () => {
    expect(isPowerOfTwo(256)).toBe(true);
    expect(isPowerOfTwo(512)).toBe(true);
    expect(isPowerOfTwo(16)).toBe(true);
    expect(isPowerOfTwo(255)).toBe(false);
    expect(isPowerOfTwo(300)).toBe(false);
    const facade = readSrc("map/facades.ts");
    expect(facade).toMatch(/canvas\.width = 256/);
    expect(facade).toMatch(/canvas\.height = 256/);
    const boards = readSrc("map/trackGuidance.ts");
    expect(boards).toMatch(/canvas\.width = 256/);
    expect(boards).toMatch(/canvas\.height = 256/);
  });
});
