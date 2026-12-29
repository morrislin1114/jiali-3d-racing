import { describe, expect, it } from "vitest";
import { sanitizeNickname } from "../game/nickname";

describe("nickname filter", () => {
  it("accepts 1-12 character nicknames", () => {
    expect(sanitizeNickname("佳里風").ok).toBe(true);
    expect(sanitizeNickname("A").ok).toBe(true);
    expect(sanitizeNickname("一二三四五六七八九十甲乙").ok).toBe(true);
  });

  it("rejects empty or too long names", () => {
    expect(sanitizeNickname("").ok).toBe(false);
    expect(sanitizeNickname("一二三四五六七八九十甲乙丙").ok).toBe(false);
  });

  it("rejects XSS payloads", () => {
    expect(sanitizeNickname("<script>").ok).toBe(false);
    expect(sanitizeNickname("a\"b").ok).toBe(false);
    expect(sanitizeNickname("javascript:alert(1)").ok).toBe(false);
  });

  it("rejects Taiwan mobile and landline patterns including separators", () => {
    for (const phone of [
      "0912345678",
      "0912-345-678",
      "0912.345.678",
      "0912/345/678",
      "0912,345,678",
      "886912345678",
      "+886912345678",
      "06-7223392",
      "067223392",
      "02-2345-6789",
      "06-722-1234",
      "049-123-456",
      "082-12-3456",
    ]) {
      expect(sanitizeNickname(phone).ok, phone).toBe(false);
    }
  });

  it("strips NUL and BiDi override characters", () => {
    expect(sanitizeNickname("\u0000").ok).toBe(false);
    expect(sanitizeNickname("\u202E").ok).toBe(false);
    const cleaned = sanitizeNickname("佳\u0000里\u202E");
    expect(cleaned.ok).toBe(true);
    if (cleaned.ok) expect(cleaned.value).toBe("佳里");
  });

  it("rejects basic profanity", () => {
    expect(sanitizeNickname("fuck").ok).toBe(false);
    expect(sanitizeNickname("白痴王").ok).toBe(false);
  });
});
