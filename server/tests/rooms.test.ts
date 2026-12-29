import { describe, expect, it } from "vitest";
import { RateLimiter } from "../src/rateLimit";
import { RoomManager } from "../src/rooms";
import { validatePlayerState } from "../src/bounds";

const finished = (totalMs: number) => ({
  x: 12,
  y: 8,
  headingDeg: 90,
  speed: 20,
  lap: 2,
  nextCheckpoint: 3,
  finished: true,
  totalMs,
});

describe("room manager", () => {
  it("creates and joins a room", () => {
    const mgr = new RoomManager();
    const created = mgr.create("p1", "阿風", "saltwind");
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.room.code).toHaveLength(4);
    const joined = mgr.join("p2", created.room.code, "蔗香", "cane");
    expect(joined.ok).toBe(true);
    expect(created.room.players.size).toBe(2);
  });

  it("caps rooms at 4 players", () => {
    const mgr = new RoomManager();
    const created = mgr.create("p1", "房主", "saltwind");
    if (!created.ok) throw new Error("create failed");
    expect(mgr.join("p2", created.room.code, "二", "cane").ok).toBe(true);
    expect(mgr.join("p3", created.room.code, "三", "nightmarket").ok).toBe(true);
    expect(mgr.join("p4", created.room.code, "四", "saltwind").ok).toBe(true);
    const fifth = mgr.join("p5", created.room.code, "五", "cane");
    expect(fifth.ok).toBe(false);
  });

  it("caps total active rooms", () => {
    const mgr = new RoomManager(4, 2);
    expect(mgr.create("a", "一", "saltwind").ok).toBe(true);
    expect(mgr.create("b", "二", "cane").ok).toBe(true);
    expect(mgr.create("c", "三", "nightmarket").ok).toBe(false);
  });

  it("syncs state and keeps finished rooms for playAgain", () => {
    const mgr = new RoomManager();
    const created = mgr.create("p1", "房主", "saltwind");
    if (!created.ok) throw new Error("create failed");
    mgr.join("p2", created.room.code, "蔗香", "cane");
    mgr.start("p1");
    mgr.setRacing(created.room.code);
    mgr.updateState("p1", finished(90000));
    mgr.updateState("p2", finished(95000));
    const room = mgr.roomOf("p1");
    expect(room?.phase).toBe("finished");
    expect(mgr.rooms.has(created.room.code)).toBe(true);
    const again = mgr.playAgain("p1");
    expect(again?.phase).toBe("lobby");
    expect(again?.players.get("p1")?.state.finished).toBe(false);
  });

  it("rejects duplicate start outside lobby", () => {
    const mgr = new RoomManager();
    const created = mgr.create("p1", "房主", "saltwind");
    if (!created.ok) throw new Error("create failed");
    mgr.join("p2", created.room.code, "蔗香", "cane");
    expect(mgr.start("p1").ok).toBe(true);
    expect(mgr.start("p1").ok).toBe(false);
  });

  it("finishes the race when an unfinished opponent disconnects", () => {
    const mgr = new RoomManager();
    const created = mgr.create("p1", "房主", "saltwind");
    if (!created.ok) throw new Error("create failed");
    mgr.join("p2", created.room.code, "蔗香", "cane");
    mgr.start("p1");
    mgr.setRacing(created.room.code);
    mgr.updateState("p1", finished(88000));
    const left = mgr.leave("p2");
    expect(left.justFinished).toBe(true);
    expect(left.room?.phase).toBe("finished");
    expect(mgr.podium(left.room!).rows[0].totalMs).toBe(88000);
  });

  it("clears countdown timers when a room resets or empties", async () => {
    const mgr = new RoomManager();
    const created = mgr.create("p1", "房主", "saltwind");
    if (!created.ok) throw new Error("create failed");
    let fired = false;
    const handle = setTimeout(() => {
      fired = true;
    }, 30);
    mgr.addCountdownTimer(created.room.code, handle);
    mgr.clearCountdown(created.room.code);
    await new Promise((r) => setTimeout(r, 50));
    expect(fired).toBe(false);
    mgr.leave("p1");
    expect(mgr.rooms.size).toBe(0);
  });

  it("purges empty rooms from memory", () => {
    const mgr = new RoomManager();
    const created = mgr.create("p1", "房主", "saltwind");
    if (!created.ok) throw new Error("create failed");
    mgr.leave("p1");
    expect(mgr.rooms.size).toBe(0);
  });

  it("rejects negative totalMs and keeps zero as a real value", () => {
    expect(validatePlayerState({ ...finished(-1) })).toBe(false);
    expect(validatePlayerState({ ...finished(0), finished: false })).toBe(true);
    const mgr = new RoomManager();
    const created = mgr.create("p1", "房主", "saltwind");
    if (!created.ok) throw new Error("create failed");
    mgr.join("p2", created.room.code, "蔗香", "cane");
    mgr.start("p1");
    mgr.setRacing(created.room.code);
    expect(mgr.updateState("p1", finished(-5))).toBeNull();
    mgr.updateState("p1", finished(0));
    mgr.updateState("p2", finished(10));
    const room = mgr.roomOf("p1")!;
    expect(mgr.podium(room).rows[0].totalMs).toBe(0);
  });
});

describe("rate limit", () => {
  it("blocks a connection after the per-window cap", () => {
    const limiter = new RateLimiter(3, 1000);
    expect(limiter.allow("c1", 1000)).toBe(true);
    expect(limiter.allow("c1", 1001)).toBe(true);
    expect(limiter.allow("c1", 1002)).toBe(true);
    expect(limiter.allow("c1", 1003)).toBe(false);
    expect(limiter.allow("c1", 2100)).toBe(true);
  });
});
