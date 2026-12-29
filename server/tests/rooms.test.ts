import { describe, expect, it } from "vitest";
import { RateLimiter } from "../src/rateLimit";
import { RoomManager } from "../src/rooms";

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

  it("syncs state and purges finished rooms", () => {
    const mgr = new RoomManager();
    const created = mgr.create("p1", "房主", "saltwind");
    if (!created.ok) throw new Error("create failed");
    mgr.join("p2", created.room.code, "對手", "cane");
    mgr.start("p1");
    mgr.setRacing(created.room.code);
    const room = mgr.updateState("p1", {
      x: 12,
      y: 8,
      headingDeg: 90,
      speed: 20,
      lap: 2,
      nextCheckpoint: 3,
      finished: true,
      totalMs: 90000,
    });
    expect(room?.players.get("p1")?.state.x).toBe(12);
    mgr.updateState("p2", {
      x: 10,
      y: 7,
      headingDeg: 80,
      speed: 18,
      lap: 2,
      nextCheckpoint: 3,
      finished: true,
      totalMs: 95000,
    });
    const finished = mgr.roomOf("p1");
    expect(finished?.phase).toBe("finished");
    const snap = mgr.snapshot(finished!);
    expect(snap.cars).toHaveLength(2);
    mgr.purgeFinished(created.room.code);
    expect(mgr.rooms.has(created.room.code)).toBe(false);
    expect(mgr.playerRoom.has("p1")).toBe(false);
  });

  it("purges empty rooms from memory", () => {
    const mgr = new RoomManager();
    const created = mgr.create("p1", "房主", "saltwind");
    if (!created.ok) throw new Error("create failed");
    mgr.leave("p1");
    expect(mgr.rooms.size).toBe(0);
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
