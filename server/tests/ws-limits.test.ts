import { createServer } from "node:http";
import { describe, expect, it } from "vitest";
import { WebSocket, WebSocketServer } from "ws";
import { MAX_PAYLOAD } from "../src/limits";

describe("websocket maxPayload", () => {
  it("exports a 4096-byte payload cap", () => {
    expect(MAX_PAYLOAD).toBe(4096);
  });

  it("closes a connection that exceeds maxPayload", async () => {
    const server = createServer();
    const wss = new WebSocketServer({ server, maxPayload: MAX_PAYLOAD });
    wss.on("connection", (socket) => {
      socket.on("error", () => {
        /* oversized frames are rejected by maxPayload */
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address();
    if (!addr || typeof addr === "string") throw new Error("no port");
    const closed = await new Promise<boolean>((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${addr.port}`);
      ws.on("open", () => ws.send("x".repeat(MAX_PAYLOAD + 10)));
      ws.on("close", () => resolve(true));
      setTimeout(() => resolve(false), 1500);
    });
    expect(closed).toBe(true);
    await new Promise<void>((resolve, reject) => wss.close((err) => (err ? reject(err) : resolve())));
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });
});
