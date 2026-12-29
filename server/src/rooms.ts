import { randomBytes, randomUUID } from "node:crypto";
import { validatePlayerState } from "./bounds.js";
import { sanitizeCarId, sanitizeNickname } from "./nickname.js";

export type PlayerState = {
  x: number;
  y: number;
  headingDeg: number;
  speed: number;
  lap: number;
  nextCheckpoint: number;
  finished: boolean;
  totalMs: number;
};

export type Player = {
  id: string;
  nickname: string;
  carId: string;
  host: boolean;
  state: PlayerState;
};

export type Room = {
  code: string;
  hostId: string;
  players: Map<string, Player>;
  phase: "lobby" | "countdown" | "racing" | "finished";
  createdAt: number;
  finishedAt: number | null;
  countdownTimers: ReturnType<typeof setTimeout>[];
};

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_ATTEMPTS = 24;
export const FINISHED_IDLE_MS = 90_000;

export function generateRoomCode(): string {
  const bytes = randomBytes(4);
  let out = "";
  for (let i = 0; i < 4; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

function emptyState(): PlayerState {
  return {
    x: 0,
    y: 0,
    headingDeg: 0,
    speed: 0,
    lap: 1,
    nextCheckpoint: 1,
    finished: false,
    totalMs: 0,
  };
}

export class RoomManager {
  rooms = new Map<string, Room>();
  playerRoom = new Map<string, string>();

  constructor(
    readonly maxPlayers = 4,
    readonly maxRooms = 80,
  ) {}

  create(playerId: string, nicknameRaw: unknown, carRaw: unknown): { ok: true; room: Room } | { ok: false; reason: string } {
    if (this.rooms.size >= this.maxRooms) return { ok: false, reason: "房間數已達上限" };
    const nick = sanitizeNickname(nicknameRaw);
    if (!nick.ok) return nick;
    const carId = sanitizeCarId(carRaw);
    if (!carId) return { ok: false, reason: "車款無效" };
    this.leave(playerId);
    let code = generateRoomCode();
    let guard = 0;
    while (this.rooms.has(code) && guard < CODE_ATTEMPTS) {
      code = generateRoomCode();
      guard += 1;
    }
    if (this.rooms.has(code)) return { ok: false, reason: "房間數已達上限" };
    const player: Player = { id: playerId, nickname: nick.value, carId, host: true, state: emptyState() };
    const room: Room = {
      code,
      hostId: playerId,
      players: new Map([[playerId, player]]),
      phase: "lobby",
      createdAt: Date.now(),
      finishedAt: null,
      countdownTimers: [],
    };
    this.rooms.set(code, room);
    this.playerRoom.set(playerId, code);
    return { ok: true, room };
  }

  join(
    playerId: string,
    codeRaw: unknown,
    nicknameRaw: unknown,
    carRaw: unknown,
  ): { ok: true; room: Room } | { ok: false; reason: string } {
    if (typeof codeRaw !== "string") return { ok: false, reason: "房間代碼無效" };
    const code = codeRaw.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return { ok: false, reason: "找不到房間" };
    if (room.phase !== "lobby") return { ok: false, reason: "比賽已開始" };
    if (room.players.size >= this.maxPlayers) return { ok: false, reason: "房間已滿" };
    const nick = sanitizeNickname(nicknameRaw);
    if (!nick.ok) return nick;
    const carId = sanitizeCarId(carRaw);
    if (!carId) return { ok: false, reason: "車款無效" };
    this.leave(playerId);
    room.players.set(playerId, {
      id: playerId,
      nickname: nick.value,
      carId,
      host: false,
      state: emptyState(),
    });
    this.playerRoom.set(playerId, code);
    return { ok: true, room };
  }

  start(playerId: string): { ok: true; room: Room } | { ok: false; reason: string } {
    const room = this.roomOf(playerId);
    if (!room) return { ok: false, reason: "尚未加入房間" };
    if (room.hostId !== playerId) return { ok: false, reason: "只有房主可以開始" };
    if (room.phase !== "lobby") return { ok: false, reason: "比賽已開始或倒數中" };
    if (room.players.size < 2) return { ok: false, reason: "至少需要 2 位玩家" };
    room.phase = "countdown";
    return { ok: true, room };
  }

  setRacing(code: string) {
    const room = this.rooms.get(code);
    if (room && room.phase === "countdown") room.phase = "racing";
  }

  addCountdownTimer(code: string, handle: ReturnType<typeof setTimeout>) {
    const room = this.rooms.get(code);
    if (room) room.countdownTimers.push(handle);
  }

  clearCountdown(code: string) {
    const room = this.rooms.get(code);
    if (!room) return;
    for (const handle of room.countdownTimers) clearTimeout(handle);
    room.countdownTimers = [];
  }

  updateState(playerId: string, next: PlayerState): Room | null {
    if (!validatePlayerState(next)) return null;
    const room = this.roomOf(playerId);
    if (!room || (room.phase !== "racing" && room.phase !== "countdown")) return null;
    const player = room.players.get(playerId);
    if (!player) return null;
    player.state = next;
    this.maybeFinish(room);
    return room;
  }

  maybeFinish(room: Room): boolean {
    if (room.phase !== "racing" && room.phase !== "countdown") return false;
    if (room.players.size === 0) return false;
    if (![...room.players.values()].every((p) => p.state.finished)) return false;
    room.phase = "finished";
    room.finishedAt = Date.now();
    this.clearCountdown(room.code);
    return true;
  }

  playAgain(playerId: string): Room | null {
    const room = this.roomOf(playerId);
    if (!room) return null;
    if (room.hostId !== playerId) return room;
    this.clearCountdown(room.code);
    room.phase = "lobby";
    room.finishedAt = null;
    for (const p of room.players.values()) p.state = emptyState();
    return room;
  }

  leave(playerId: string): { room: Room | null; justFinished: boolean } {
    const code = this.playerRoom.get(playerId);
    if (!code) return { room: null, justFinished: false };
    const room = this.rooms.get(code);
    this.playerRoom.delete(playerId);
    if (!room) return { room: null, justFinished: false };
    room.players.delete(playerId);
    if (room.players.size === 0) {
      this.clearCountdown(code);
      this.rooms.delete(code);
      return { room: null, justFinished: false };
    }
    if (room.hostId === playerId) {
      const nextHost = room.players.keys().next().value as string | undefined;
      if (nextHost) {
        room.hostId = nextHost;
        const p = room.players.get(nextHost);
        if (p) p.host = true;
      }
    }
    const justFinished = this.maybeFinish(room);
    return { room, justFinished };
  }

  purgeFinished(code: string) {
    const room = this.rooms.get(code);
    if (!room || room.phase !== "finished") return;
    this.clearCountdown(code);
    for (const id of room.players.keys()) this.playerRoom.delete(id);
    this.rooms.delete(code);
  }

  purgeIdleFinished(now = Date.now(), idleMs = FINISHED_IDLE_MS) {
    for (const room of [...this.rooms.values()]) {
      if (room.phase === "finished" && room.finishedAt && now - room.finishedAt >= idleMs) {
        this.purgeFinished(room.code);
      }
    }
  }

  roomOf(playerId: string): Room | null {
    const code = this.playerRoom.get(playerId);
    return code ? this.rooms.get(code) ?? null : null;
  }

  snapshot(room: Room) {
    return {
      type: "snapshot" as const,
      t: Date.now(),
      cars: [...room.players.values()].map((p) => ({
        id: p.id,
        nickname: p.nickname,
        carId: p.carId,
        x: p.state.x,
        y: p.state.y,
        headingDeg: p.state.headingDeg,
        speed: p.state.speed,
        lap: p.state.lap,
        finished: p.state.finished,
      })),
    };
  }

  podium(room: Room) {
    const rows = [...room.players.values()]
      .map((p) => ({
        id: p.id,
        nickname: p.nickname,
        totalMs: Number.isFinite(p.state.totalMs) ? p.state.totalMs : 999999,
      }))
      .sort((a, b) => a.totalMs - b.totalMs)
      .map((r, i) => ({ ...r, place: i + 1 }));
    return { type: "podium" as const, rows };
  }

  publicRoom(room: Room, you: string) {
    return {
      type: "room" as const,
      code: room.code,
      hostId: room.hostId,
      you,
      phase: room.phase,
      players: [...room.players.values()].map((p) => ({
        id: p.id,
        nickname: p.nickname,
        carId: p.carId,
        host: p.host,
      })),
    };
  }
}

export function newPlayerId(): string {
  return randomUUID();
}
