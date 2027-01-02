import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DISCLAIMERS, osmAttributionText } from "../ui/legal";

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (/\.(ts|js|css|html)$/.test(name) && !p.includes("/tests/")) acc.push(p);
  }
  return acc;
}

describe("legal and security red lines", () => {
  it("keeps OSM attribution and a 0+ rating", () => {
    expect(osmAttributionText()).toBe("© OpenStreetMap contributors (ODbL 1.0)");
    expect(DISCLAIMERS.rating).toBe("普遍級（0+）");
    expect(DISCLAIMERS.osmCopyrightUrl).toBe("https://www.openstreetmap.org/copyright");
  });

  it("uses zero innerHTML and zero iframe in the client source", () => {
    const files = walk(SRC);
    expect(files.length).toBeGreaterThan(8);
    for (const file of files) {
      const src = readFileSync(file, "utf8");
      expect(src, file).not.toMatch(/\.innerHTML\b/);
      expect(src, file).not.toMatch(/<iframe[\s>]/i);
    }
  });
});
