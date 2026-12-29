export type LobbyPlayer = {
  id: string;
  nickname: string;
  carId: string;
  host: boolean;
};

export type NetHandlers = {
  onStatus: (text: string, online: boolean) => void;
  onRoom: (room: { code: string; hostId: string; players: LobbyPlayer[]; you: string }) => void;
  onCountdown: (n: number) => void;
  onRaceStart: () => void;
  onSnapshot: (payload: {
    t: number;
    cars: Array<{
      id: string;
      nickname?: string;
      carId?: string;
      x: number;
      y: number;
      headingDeg: number;
      speed: number;
      lap: number;
      finished: boolean;
    }>;
  }) => void;
  onPodium: (rows: Array<{ id: string; nickname: string; totalMs: number; place: number }>) => void;
  onError: (message: string) => void;
};

function defaultWsUrl(): string | null {
  const env = import.meta.env.VITE_WS_URL;
  if (env) return env;
  if (location.hostname === "127.0.0.1" || location.hostname === "localhost") {
    return `ws://${location.hostname}:8787`;
  }
  return null;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  connected = false;
  playerId = "";
  roomCode = "";

  constructor(private handlers: NetHandlers) {}

  get url() {
    return defaultWsUrl();
  }

  connect() {
    const url = this.url;
    if (!url) {
      this.handlers.onStatus("多人連線未設定（單人模式可玩）", false);
      return;
    }
    try {
      this.ws = new WebSocket(url);
    } catch {
      this.handlers.onStatus("無法連線多人伺服器（單人模式可玩）", false);
      return;
    }
    this.ws.addEventListener("open", () => {
      this.connected = true;
      this.handlers.onStatus("多人伺服器已連線", true);
    });
    this.ws.addEventListener("close", () => {
      this.connected = false;
      this.handlers.onStatus("多人伺服器離線（單人模式可玩）", false);
    });
    this.ws.addEventListener("error", () => {
      this.connected = false;
      this.handlers.onStatus("多人伺服器離線（單人模式可玩）", false);
    });
    this.ws.addEventListener("message", (ev) => this.onMessage(String(ev.data)));
  }

  create(nickname: string, carId: string) {
    this.send({ type: "create", nickname, carId });
  }

  join(code: string, nickname: string, carId: string) {
    this.send({ type: "join", code, nickname, carId });
  }

  start() {
    this.send({ type: "start" });
  }

  playAgain() {
    this.send({ type: "playAgain" });
  }

  sendState(state: {
    x: number;
    y: number;
    headingDeg: number;
    speed: number;
    lap: number;
    nextCheckpoint: number;
    finished: boolean;
    totalMs: number;
  }) {
    this.send({ type: "state", ...state });
  }

  private send(payload: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private onMessage(raw: string) {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }
    const type = msg.type;
    if (type === "welcome") this.playerId = String(msg.id ?? "");
    if (type === "room") {
      this.roomCode = String(msg.code ?? "");
      this.handlers.onRoom({
        code: this.roomCode,
        hostId: String(msg.hostId ?? ""),
        players: (msg.players as LobbyPlayer[]) ?? [],
        you: String(msg.you ?? this.playerId),
      });
    }
    if (type === "countdown") this.handlers.onCountdown(Number(msg.n ?? 0));
    if (type === "raceStart") this.handlers.onRaceStart();
    if (type === "snapshot") {
      this.handlers.onSnapshot(msg as never);
    }
    if (type === "podium") {
      this.handlers.onPodium((msg.rows as never) ?? []);
    }
    if (type === "error") this.handlers.onError(String(msg.message ?? "連線錯誤"));
  }
}
