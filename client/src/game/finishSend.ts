export type StatePayload = {
  x: number;
  y: number;
  headingDeg: number;
  speed: number;
  lap: number;
  nextCheckpoint: number;
  finished: boolean;
  totalMs: number;
};

export function createStateSender(intervalMs = 50) {
  let lastSent = -Infinity;
  let finishSent = false;
  return {
    reset() {
      lastSent = -Infinity;
      finishSent = false;
    },
    shouldSend(now: number, finished: boolean): boolean {
      if (finished && !finishSent) {
        finishSent = true;
        lastSent = now;
        return true;
      }
      if (finished) return false;
      if (now - lastSent >= intervalMs) {
        lastSent = now;
        return true;
      }
      return false;
    },
  };
}
