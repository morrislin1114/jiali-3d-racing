export type ClientMessage =
  | { type: "create"; nickname: string; carId: string }
  | { type: "join"; code: string; nickname: string; carId: string }
  | { type: "start" }
  | { type: "playAgain" }
  | {
      type: "state";
      x: number;
      y: number;
      headingDeg: number;
      speed: number;
      lap: number;
      nextCheckpoint: number;
      finished: boolean;
      totalMs: number;
    }
  | { type: "leave" }
  | { type: "ping" };

function isFiniteNumber(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

export function parseClientMessage(raw: string): ClientMessage | null {
  if (raw.length > 2000) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const msg = data as Record<string, unknown>;
  switch (msg.type) {
    case "create":
      if (typeof msg.nickname !== "string" || typeof msg.carId !== "string") return null;
      return { type: "create", nickname: msg.nickname, carId: msg.carId };
    case "join":
      if (typeof msg.code !== "string" || typeof msg.nickname !== "string" || typeof msg.carId !== "string") return null;
      return { type: "join", code: msg.code, nickname: msg.nickname, carId: msg.carId };
    case "start":
      return { type: "start" };
    case "playAgain":
      return { type: "playAgain" };
    case "leave":
      return { type: "leave" };
    case "ping":
      return { type: "ping" };
    case "state":
      if (
        !isFiniteNumber(msg.x) ||
        !isFiniteNumber(msg.y) ||
        !isFiniteNumber(msg.headingDeg) ||
        !isFiniteNumber(msg.speed) ||
        !isFiniteNumber(msg.lap) ||
        !isFiniteNumber(msg.nextCheckpoint) ||
        typeof msg.finished !== "boolean" ||
        !isFiniteNumber(msg.totalMs)
      ) {
        return null;
      }
      return {
        type: "state",
        x: msg.x,
        y: msg.y,
        headingDeg: msg.headingDeg,
        speed: msg.speed,
        lap: msg.lap,
        nextCheckpoint: msg.nextCheckpoint,
        finished: msg.finished,
        totalMs: msg.totalMs,
      };
    default:
      return null;
  }
}
