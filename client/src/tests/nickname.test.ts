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

  it("rejects Taiwan mobile and landline patterns", () => {
    expect(sanitizeNickname("0912345678").ok).toBe(false);
    expect(sanitizeNickname("0912-345-678").ok).toBe(false);
    expect(sanitizeNickname("06-7223392").ok).toBe(false);
    expect(sanitizeNickname("067223392").ok).toBe(false);
  });

  it("rejects basic profanity", () => {
    expect(sanitizeNickname("fuck").ok).toBe(false);
    expect(sanitizeNickname("白痴王").ok).toBe(false);
  });
});
