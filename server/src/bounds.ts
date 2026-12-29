import type { PlayerState } from "./rooms.js";

const MAX_COORD = 8000;
const MAX_SPEED = 120;
const MAX_TOTAL_MS = 30 * 60 * 1000;

export function validatePlayerState(next: PlayerState): boolean {
  if (!Number.isFinite(next.x) || Math.abs(next.x) > MAX_COORD) return false;
  if (!Number.isFinite(next.y) || Math.abs(next.y) > MAX_COORD) return false;
  if (!Number.isFinite(next.headingDeg)) return false;
  if (!Number.isFinite(next.speed) || Math.abs(next.speed) > MAX_SPEED) return false;
  if (!Number.isInteger(next.lap) || next.lap < 1 || next.lap > 2) return false;
  if (!Number.isInteger(next.nextCheckpoint) || next.nextCheckpoint < 1 || next.nextCheckpoint > 16) return false;
  if (typeof next.finished !== "boolean") return false;
  if (!Number.isFinite(next.totalMs) || next.totalMs < 0 || next.totalMs > MAX_TOTAL_MS) return false;
  return true;
}
