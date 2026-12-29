const PROFANITY = ["fuck", "shit", "bitch", "幹你", "操你", "靠北", "白痴", "智障", "去死"];
const XSS_RE = /[<>&"'`\\]/;
const STRIP_RE = /[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;
const SEP_RE = /[\s.\-_()＋+,/]/g;

export function stripNicknameNoise(raw: string): string {
  return raw.replace(STRIP_RE, "");
}

export function phoneKey(value: string): string {
  return value.replace(SEP_RE, "");
}

export function looksLikePhoneNumber(value: string): boolean {
  const compact = phoneKey(value);
  if (/09\d{8}/.test(compact)) return true;
  if (/8869\d{8}/.test(compact)) return true;
  if (/0(?:37|49|82|89|836)\d{6,7}/.test(compact)) return true;
  if (/0[2-8]\d{7,8}/.test(compact)) return true;
  return false;
}

export function sanitizeNickname(raw: unknown): { ok: true; value: string } | { ok: false; reason: string } {
  if (typeof raw !== "string") return { ok: false, reason: "暱稱格式錯誤" };
  const value = stripNicknameNoise(raw).normalize("NFKC").trim().replace(/\s+/g, " ");
  if (looksLikePhoneNumber(value)) return { ok: false, reason: "請勿輸入電話號碼" };
  const chars = [...value];
  if (chars.length < 1 || chars.length > 12) return { ok: false, reason: "暱稱需為 1–12 個字" };
  if (XSS_RE.test(value) || /javascript:/i.test(value)) return { ok: false, reason: "暱稱含有不允許的字元" };
  const lower = value.toLowerCase();
  if (PROFANITY.some((w) => lower.includes(w))) return { ok: false, reason: "暱稱含有不當用語" };
  return { ok: true, value };
}

export function sanitizeCarId(raw: unknown): string | null {
  if (raw === "saltwind" || raw === "cane" || raw === "nightmarket") return raw;
  return null;
}
