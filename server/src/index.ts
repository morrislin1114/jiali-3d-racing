import { createServer } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import { handleHttp } from "./http.js";
import { parseClientMessage } from "./protocol.js";
import { RateLimiter } from "./rateLimit.js";
import { newPlayerId, RoomManager, type Room } from "./rooms.js";

const PORT = Number(process.env.PORT || 8787);
const rooms = new RoomManager();
const limiter = new RateLimiter(40, 1000);
const sockets = new Map<string, WebSocket>();

const server = createServer((req, res) => {
  if (handleHttp(req, res)) return;
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  res.end("not found");
});

const wss = new WebSocketServer({ server });

function send(ws: WebSocket, payload: unknown) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(payload));
}

function broadcast(room: Room, payload: unknown) {
  for (const id of room.players.keys()) {
    const ws = sockets.get(id);
    if (ws) send(ws, payload);
  }
}

function emitRoom(room: Room) {
  for (const id of room.players.keys()) {
    const ws = sockets.get(id);
    if (ws) send(ws, rooms.publicRoom(room, id));
  }
}

wss.on("connection", (ws) => {
  const playerId = newPlayerId();
  sockets.set(playerId, ws);
  send(ws, { type: "welcome", id: playerId });

  ws.on("message", (data) => {
    if (!limiter.allow(playerId)) {
      send(ws, { type: "error", message: "訊息過於頻繁" });
      return;
    }
    const msg = parseClientMessage(String(data));
    if (!msg) {
      send(ws, { type: "error", message: "訊息格式無效" });
      return;
    }
    if (msg.type === "ping") {
      send(ws, { type: "pong" });
      return;
    }
    if (msg.type === "create") {
      const result = rooms.create(playerId, msg.nickname, msg.carId);
      if (!result.ok) return send(ws, { type: "error", message: result.reason });
      emitRoom(result.room);
      return;
    }
    if (msg.type === "join") {
      const result = rooms.join(playerId, msg.code, msg.nickname, msg.carId);
      if (!result.ok) return send(ws, { type: "error", message: result.reason });
      emitRoom(result.room);
      return;
    }
    if (msg.type === "start") {
      const result = rooms.start(playerId);
      if (!result.ok) return send(ws, { type: "error", message: result.reason });
      const room = result.room;
      let n = 3;
      const tick = () => {
        broadcast(room, { type: "countdown", n });
        if (n <= 0) {
          rooms.setRacing(room.code);
          broadcast(room, { type: "raceStart" });
          return;
        }
        n -= 1;
        setTimeout(tick, 1000);
      };
      tick();
      return;
    }
    if (msg.type === "state") {
      const room = rooms.updateState(playerId, {
        x: msg.x,
        y: msg.y,
        headingDeg: msg.headingDeg,
        speed: msg.speed,
        lap: msg.lap,
        nextCheckpoint: msg.nextCheckpoint,
        finished: msg.finished,
        totalMs: msg.totalMs,
      });
      if (room?.phase === "finished") {
        broadcast(room, rooms.podium(room));
        rooms.purgeFinished(room.code);
      }
      return;
    }
    if (msg.type === "playAgain") {
      const room = rooms.playAgain(playerId);
      if (room) emitRoom(room);
      return;
    }
    if (msg.type === "leave") {
      const room = rooms.leave(playerId);
      if (room) emitRoom(room);
    }
  });

  ws.on("close", () => {
    const room = rooms.leave(playerId);
    sockets.delete(playerId);
    limiter.clear(playerId);
    if (room) emitRoom(room);
  });
});

setInterval(() => {
  for (const room of rooms.rooms.values()) {
    if (room.phase === "racing" || room.phase === "countdown") {
      broadcast(room, rooms.snapshot(room));
    }
  }
}, 50);

server.listen(PORT, () => {
  console.log(`jiali server listening on ${PORT}`);
});

export { server, rooms };
