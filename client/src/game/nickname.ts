const PROFANITY = [
  "fuck",
  "shit",
  "bitch",
  "幹你",
  "操你",
  "靠北",
  "白痴",
  "智障",
  "去死",
];

const MOBILE_RE = /09\d{2}-?\d{3}-?\d{3}/;
const LANDLINE_RE = /(?:\(0\d{1,2}\)|0\d{1,2})-?\d{6,8}/;
const XSS_RE = /[<>&"'`\\]/;

export type NicknameResult =
  | { ok: true; value: string }
  | { ok: false; reason: string };

export function sanitizeNickname(raw: string): NicknameResult {
  const value = raw.normalize("NFKC").trim().replace(/\s+/g, " ");
  const chars = [...value];
  if (chars.length < 1 || chars.length > 12) {
    return { ok: false, reason: "暱稱需為 1–12 個字" };
  }
  if (XSS_RE.test(value) || /javascript:/i.test(value)) {
    return { ok: false, reason: "暱稱含有不允許的字元" };
  }
  if (MOBILE_RE.test(value.replace(/\s/g, "")) || LANDLINE_RE.test(value.replace(/\s/g, ""))) {
    return { ok: false, reason: "請勿輸入電話號碼" };
  }
  const lower = value.toLowerCase();
  if (PROFANITY.some((w) => lower.includes(w))) {
    return { ok: false, reason: "暱稱含有不當用語" };
  }
  return { ok: true, value };
}

export function nicknameWarning(): string {
  return "請勿輸入真實姓名、電話等個人資料";
}
