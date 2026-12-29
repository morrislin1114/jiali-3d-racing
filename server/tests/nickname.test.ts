import { describe, expect, it } from "vitest";
import { sanitizeNickname } from "../src/nickname";

describe("server nickname filter", () => {
  it("rejects expanded phone formats and control characters", () => {
    for (const phone of [
      "02-2345-6789",
      "0912.345.678",
      "0912/345/678",
      "0912,345,678",
      "886912345678",
      "+886912345678",
      "06-722-1234",
      "049-123-456",
      "082-12-3456",
    ]) {
      expect(sanitizeNickname(phone).ok, phone).toBe(false);
    }
    expect(sanitizeNickname("\u0000").ok).toBe(false);
    expect(sanitizeNickname("\u202E").ok).toBe(false);
  });
});
