import "./style.css";
import { CARS, carById, type CarId } from "./game/cars";
import {
  createFollowCamera,
  cycleCamera,
  DEFAULT_CAMERA_PRESET,
  stepFollowCamera,
  type CameraPresetId,
  type FollowCameraState,
} from "./game/camera";
import { createRecorder, loadGhost, sampleGhost, saveGhostIfBest, type GhostRecord } from "./game/ghost";
import { medalFor, MODES, modeById, type ModeId } from "./game/modes";
import { nicknameWarning, sanitizeNickname } from "./game/nickname";
import { createCar, refillNitro, resetCar, rpmOf, speedKmh, stepCar, type CarState } from "./game/physics";
import { SnapshotBuffer } from "./game/interpolate";
import { buildTrack, closestOnTrack, createLapState, isShortcutAttempt, updateLapState, type LapState, type TrackRuntime } from "./game/track";
import { createStateSender } from "./game/finishSend";
import { computeRallyCallout, detectMajorCorners } from "./game/turnGuidance";
import { GameAudio } from "./audio/sfx";
import { InputController } from "./input/controls";
import { GameView } from "./scene/view";
import { nextTheme, THEMES, type ThemeId } from "./scene/themes";
import { MultiplayerClient, type LobbyPlayer } from "./net/client";
import { el, setText } from "./ui/dom";
import { DISCLAIMERS, osmAttributionText } from "./ui/legal";
import { drawMinimap } from "./ui/minimap";
import { LANDMARKS, nearestNamedRoad } from "./world/osm";
import { dist } from "./game/geo";

const audio = new GameAudio();
const input = new InputController();
const params = new URLSearchParams(location.search);
const shot = params.get("shot");

type Screen = "home" | "lobby" | "race";

const state = {
  screen: "home" as Screen,
  nickname: "玩家",
  carId: "saltwind" as CarId,
  modeId: (shot === "roundabout" ? "freeroam" : shot === "night" ? "circuit-roundabout" : "freeroam") as ModeId,
  theme: (shot === "night" ? "night" : "sunset") as ThemeId,
  single: true,
  racing: false,
  countdown: 0,
  track: buildTrack("freeroam") as TrackRuntime,
  car: null as unknown as CarState,
  lap: createLapState() as LapState,
  startedAt: 0,
  lastLapMs: 0,
  opponents: [] as Array<{ id: string; nickname: string; carId: CarId; pose: CarState; lap: number }>,
  ghost: loadGhost() as GhostRecord | null,
  recorder: createRecorder(),
  finished: false,
  cameraPreset: DEFAULT_CAMERA_PRESET as CameraPresetId,
  discovered: new Set<string>(),
};

const app = document.querySelector<HTMLDivElement>("#app")!;
const viewEl = el("div", { id: "view" });
const ui = el("div", { id: "ui-root" });
app.append(viewEl, ui);

let view: GameView | null = null;
let camera: FollowCameraState | null = null;
let lastTs = 0;
let raceStarted = false;
let lastRallyKey = "";
let toastTimer = 0;

function ensureView() {
  if (!view) view = new GameView(viewEl, state.theme);
  view.setTheme(state.theme);
  return view;
}

function raceLegalFooter() {
  const footer = el("footer", { class: "legal-footer", "data-testid": "legal-footer" });
  footer.append(el("span", { class: "rating", text: DISCLAIMERS.rating, "data-testid": "rating" }));
  footer.append(document.createTextNode("｜"));
  const osm = el("a", {
    href: DISCLAIMERS.osmCopyrightUrl,
    target: "_blank",
    rel: "noopener noreferrer",
    "data-testid": "osm-attr",
  });
  osm.textContent = osmAttributionText();
  footer.append(osm);
  footer.append(document.createTextNode("｜"));
  const more = el("button", { class: "race-legal-link", text: "免責・授權・下架", "data-testid": "open-race-legal" });
  more.addEventListener("click", () => openLicenses());
  footer.append(more);
  return footer;
}

function homeLegalFooter() {
  const footer = el("footer", { class: "legal-footer", "data-testid": "legal-footer" });
  const rating = el("div");
  rating.append(el("span", { class: "rating", text: DISCLAIMERS.rating, "data-testid": "rating" }));
  rating.append(document.createTextNode("虛構娛樂作品"));
  footer.append(rating);
  footer.append(el("p", { text: DISCLAIMERS.traffic, "data-testid": "disclaimer-traffic" }));
  footer.append(el("p", { text: DISCLAIMERS.unofficial, "data-testid": "disclaimer-unofficial" }));
  footer.append(el("p", { text: DISCLAIMERS.license, "data-testid": "disclaimer-license" }));
  const osm = el("p", { "data-testid": "osm-attr" });
  const osmLink = el("a", { href: DISCLAIMERS.osmCopyrightUrl, target: "_blank", rel: "noreferrer" });
  osmLink.textContent = osmAttributionText();
  osm.append(osmLink);
  footer.append(osm);
  return footer;
}

function setModalOpen(open: boolean) {
  document.body.classList.toggle("modal-open", open);
}

function openLicenses() {
  document.getElementById("licenses-modal")?.classList.remove("hidden");
  setModalOpen(true);
}

function licensesModal() {
  const modal = el("div", { class: "modal hidden", id: "licenses-modal" });
  const card = el("div", { class: "card" });
  card.append(el("h2", { text: "免責・授權・下架" }));
  card.append(el("p", { text: DISCLAIMERS.traffic, "data-testid": "disclaimer-traffic" }));
  card.append(el("p", { text: DISCLAIMERS.unofficial, "data-testid": "disclaimer-unofficial" }));
  card.append(el("p", { text: DISCLAIMERS.license, "data-testid": "disclaimer-license" }));
  const odbl = el("p");
  odbl.append(document.createTextNode("ODbL 1.0："));
  const odblLink = el("a", { href: DISCLAIMERS.odblUrl, target: "_blank", rel: "noreferrer" });
  odblLink.textContent = DISCLAIMERS.odblUrl;
  odbl.append(odblLink);
  card.append(odbl);
  card.append(el("p", { text: "Three.js — MIT License" }));
  const contact = el("p", { "data-testid": "disclaimer-contact" });
  contact.append(document.createTextNode(`${DISCLAIMERS.contactLabel}：`));
  const contactLink = el("a", { href: DISCLAIMERS.contactUrl, target: "_blank", rel: "noreferrer" });
  contactLink.textContent = DISCLAIMERS.contactUrl;
  contact.append(contactLink);
  card.append(contact);
  const close = el("button", { class: "primary", text: "關閉" });
  close.addEventListener("click", () => {
    modal.classList.add("hidden");
    setModalOpen(false);
  });
  card.append(close);
  modal.append(card);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) {
      modal.classList.add("hidden");
      setModalOpen(false);
    }
  });
  return modal;
}

const netStatus = el("div", { class: "warn", "data-testid": "net-status" });
const snapshots = new SnapshotBuffer();
const stateSender = createStateSender(50);
const roster = new Map<string, LobbyPlayer>();

function showToast(text: string) {
  const node = document.getElementById("toast");
  if (!node) return;
  setText(node, text);
  node.classList.remove("hidden");
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => node.classList.add("hidden"), 1800);
}

function showCountdown(n: number) {
  const node = document.getElementById("countdown");
  if (!node) return;
  node.classList.remove("hidden");
  node.textContent = n > 0 ? String(n) : "GO";
  if (n <= 0) setTimeout(() => node.classList.add("hidden"), 500);
}

function sendRaceState(now: number, finished: boolean) {
  mp.sendState({
    x: state.car.x,
    y: state.car.y,
    headingDeg: state.car.headingDeg,
    speed: state.car.speed,
    lap: Math.min(2, Math.max(1, state.lap.lap)),
    nextCheckpoint: Math.min(16, Math.max(1, state.lap.nextCheckpoint)),
    finished,
    totalMs: Math.max(0, now - state.startedAt),
  });
}

const mp = new MultiplayerClient({
  onStatus: (text) => setText(netStatus, text),
  onRoom: (room) => {
    roster.clear();
    for (const p of room.players) roster.set(p.id, p);
    renderLobby(room);
  },
  onCountdown: (n) => {
    state.countdown = n;
    audio.countdown(n);
    if (state.screen !== "race") {
      state.single = false;
      beginRace(false);
      raceStarted = false;
    }
    showCountdown(n);
  },
  onRaceStart: () => {
    if (state.screen !== "race") {
      state.single = false;
      beginRace(false);
    }
    raceStarted = true;
    state.startedAt = performance.now();
    showCountdown(0);
  },
  onSnapshot: (payload) => {
    const receivedAt = Date.now();
    for (const c of payload.cars) {
      if (c.id === mp.playerId) continue;
      snapshots.push({ ...c, t: receivedAt });
    }
    state.opponents = payload.cars
      .filter((c) => c.id !== mp.playerId)
      .map((c) => {
        const known = roster.get(c.id);
        const carId = (c.carId === "saltwind" || c.carId === "cane" || c.carId === "nightmarket" ? c.carId : known?.carId) as CarId | undefined;
        return {
          id: c.id,
          nickname: c.nickname || known?.nickname || "玩家",
          carId: carId ?? "cane",
          pose: {
            ...createCar(state.track),
            x: c.x,
            y: c.y,
            headingDeg: c.headingDeg,
            speed: c.speed,
          },
          lap: c.lap,
        };
      });
  },
  onPodium: (rows) => showPodium(rows),
  onError: (message) => setText(netStatus, message),
});

function currentNickname(): string | null {
  const result = sanitizeNickname(state.nickname);
  return result.ok ? result.value : null;
}

function renderHome() {
  state.screen = "home";
  ui.replaceChildren();
  const home = el("div", { class: "home", "data-testid": "home" });
  const inner = el("div", { class: "home-inner" });
  inner.append(el("h1", { text: "台南佳里 3D 飆車" }));
  inner.append(el("p", { class: "subtitle", text: "真實佳里路網 · 自由探索 · 經典賽道 · 2–4 人房間" }));

  const ident = el("div", { class: "card" });
  ident.append(el("label", { text: "臨時暱稱" }));
  const nick = el("input", { type: "text", maxlength: "12", "data-testid": "nickname" }) as HTMLInputElement;
  nick.value = state.nickname;
  const warn = el("div", { class: "warn", text: nicknameWarning() });
  const err = el("div", { class: "error", "data-testid": "nick-error" });
  nick.addEventListener("input", () => {
    state.nickname = nick.value;
    const r = sanitizeNickname(nick.value);
    setText(err, r.ok ? "" : r.reason);
  });
  ident.append(nick, warn, err);

  const cars = el("div", { class: "cars" });
  for (const car of CARS) {
    const btn = el("button", { class: `car-btn${state.carId === car.id ? " active" : ""}`, "data-testid": `car-${car.id}` });
    btn.append(el("b", { text: car.name }), el("div", { text: car.blurb }));
    btn.addEventListener("click", () => {
      state.carId = car.id;
      renderHome();
    });
    cars.append(btn);
  }
  ident.append(el("p", { text: "選擇原創賽車" }), cars);
  inner.append(ident);

  const modeCard = el("div", { class: "card" });
  modeCard.append(el("p", { text: "選擇模式" }));
  const modes = el("div", { class: "modes" });
  for (const mode of MODES) {
    const btn = el("button", {
      class: `mode-pick${state.modeId === mode.id ? " active" : ""}`,
      "data-testid": `mode-${mode.id}`,
    });
    btn.append(el("b", { text: mode.name }), el("div", { text: mode.blurb }));
    btn.addEventListener("click", () => {
      state.modeId = mode.id;
      renderHome();
    });
    modes.append(btn);
  }
  modeCard.append(modes);
  inner.append(modeCard);

  const actions = el("div", { class: "card" });
  const sp = el("button", { class: "mode-btn", text: "開始單人遊戲", "data-testid": "start-single" });
  sp.addEventListener("click", () => {
    if (!currentNickname()) {
      setText(err, "請先輸入有效暱稱");
      return;
    }
    void startSingle();
  });
  const create = el("button", { class: "mode-btn", text: "建立多人房間", "data-testid": "create-room" });
  create.addEventListener("click", () => {
    const name = currentNickname();
    if (!name) return setText(err, "請先輸入有效暱稱");
    if (!mp.connected) return setText(netStatus, "多人伺服器離線（單人模式可玩）");
    mp.create(name, state.carId);
  });
  const joinCode = el("input", { type: "text", maxlength: "4", placeholder: "房間代碼" }) as HTMLInputElement;
  joinCode.value = (params.get("room") ?? "").toUpperCase();
  const join = el("button", { class: "ghost", text: "加入房間" });
  join.addEventListener("click", () => {
    const name = currentNickname();
    if (!name) return setText(err, "請先輸入有效暱稱");
    if (!mp.connected) return setText(netStatus, "多人伺服器離線（單人模式可玩）");
    mp.join(joinCode.value.trim().toUpperCase(), name, state.carId);
  });
  const about = el("button", { class: "ghost", text: "關於 / 授權", "data-testid": "open-licenses" });
  about.addEventListener("click", () => openLicenses());
  actions.append(el("div", { class: "row" }, [sp, create, joinCode, join, about]));
  actions.append(netStatus);
  inner.append(actions);
  home.append(inner, homeLegalFooter());
  ui.append(home, licensesModal());
}

function renderLobby(room: { code: string; hostId: string; players: LobbyPlayer[]; you: string }) {
  state.screen = "lobby";
  ui.replaceChildren();
  const lobby = el("div", { class: "lobby", "data-testid": "lobby" });
  const inner = el("div", { class: "lobby-inner" });
  inner.append(el("h1", { text: "等候房間" }));
  const code = el("p", { "data-testid": "room-code" });
  code.append(document.createTextNode("房間代碼："));
  const strong = el("b");
  strong.textContent = room.code;
  code.append(strong);
  inner.append(code);
  inner.append(el("p", { text: `模式：${modeById(state.modeId).name}` }));
  const list = el("div", { class: "card" });
  for (const p of room.players) {
    const row = el("div");
    row.textContent = `${p.nickname} · ${carById(p.carId).name}${p.host ? "（房主）" : ""}`;
    list.append(row);
  }
  inner.append(list);
  if (room.you === room.hostId) {
    const start = el("button", { class: "primary", text: "開始比賽", "data-testid": "host-start" });
    start.disabled = room.players.length < 2;
    start.addEventListener("click", () => mp.start());
    inner.append(start);
  } else {
    inner.append(el("p", { text: "等待房主開始…" }));
  }
  lobby.append(inner, homeLegalFooter());
  ui.append(lobby, licensesModal());
}

function hud() {
  const root = el("div", { class: "hud", "data-testid": "hud" });
  const canvas = el("canvas", { class: "minimap", id: "minimap", width: "132", height: "132", "data-testid": "minimap" }) as HTMLCanvasElement;
  const road = el("div", { class: "road-sign", id: "road-name", "data-testid": "road-name", text: "佳里圓環" });
  const warn = el("div", { class: "warn-sign hidden", id: "rally-callout", "data-testid": "rally-callout" });
  const actions = el("div", { class: "hud-actions" });
  const settingsBtn = el("button", { class: "icon-btn", "data-testid": "settings-toggle", text: "設定" });
  const mute = el("button", { class: "icon-btn", "data-testid": "mute-toggle", text: "🔊" });
  mute.addEventListener("click", () => {
    audio.setMuted(!audio.muted);
    mute.textContent = audio.muted ? "🔇" : "🔊";
  });
  actions.append(settingsBtn, mute);
  const settingsPop = el("div", { class: "settings-pop hidden", "data-testid": "settings-pop" });
  const themeBtn = el("button", { "data-testid": "theme-toggle", text: THEMES[state.theme].label });
  themeBtn.addEventListener("click", () => {
    state.theme = nextTheme(state.theme);
    themeBtn.textContent = THEMES[state.theme].label;
    view?.setTheme(state.theme);
  });
  const auto = el("button", {
    "data-testid": "auto-accel",
    text: input.autoAccel ? "自動加速：開" : "自動加速：關",
  });
  auto.addEventListener("click", () => {
    input.autoAccel = !input.autoAccel;
    auto.textContent = input.autoAccel ? "自動加速：開" : "自動加速：關";
  });
  const lobbyBtn = el("button", { "data-testid": "return-lobby", text: "返回大廳" });
  lobbyBtn.addEventListener("click", () => {
    state.screen = "home";
    renderHome();
  });
  settingsPop.append(themeBtn, auto, lobbyBtn);
  settingsBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    settingsPop.classList.toggle("hidden");
  });

  const speedo = el("div", { class: "speedo", "data-testid": "speedo" });
  speedo.append(el("span", { text: "速度 km/h" }), el("b", { id: "hud-speed", text: "0" }));
  const rpm = el("div", { class: "rpm" });
  rpm.append(el("i", { id: "hud-rpm" }));
  const nitro = el("div", { class: "nitro" });
  nitro.append(el("i", { id: "hud-nitro" }));
  speedo.append(el("span", { text: "轉速" }), rpm, el("span", { text: "氮氣" }), nitro);
  const meta = el("div");
  meta.append(el("span", { id: "hud-lap", text: "自由探索" }));
  meta.append(document.createTextNode(" · "));
  meta.append(el("span", { id: "hud-time", text: "0.00" }));
  speedo.append(meta);

  const tools = el("div", { class: "race-tools" });
  const resetBtn = el("button", { "data-testid": "reset-track", text: "重置車輛" });
  resetBtn.addEventListener("click", () => input.queueReset());
  tools.append(resetBtn);

  const touchClass = `touch${input.isTouch || shot === "mobile" ? " show" : ""}${input.steerMode === "slide" || shot === "mobile" ? " slide-mode" : ""}`;
  const touch = el("div", { class: touchClass, id: "touch" });
  const left = el("div", { class: "cluster steer-buttons" });
  left.append(el("button", { "data-touch": "left", text: "左" }), el("button", { "data-touch": "right", text: "右" }));
  const right = el("div", { class: "cluster" });
  right.append(
    el("button", { "data-touch": "gas", text: "油門" }),
    el("button", { "data-touch": "brake", text: "煞車" }),
    el("button", { "data-touch": "drift", text: "甩尾" }),
    el("button", { "data-touch": "nitro", text: "氮氣" }),
  );
  touch.append(left, right);
  const steerBar = el("div", {
    class: `steer-bar${(input.isTouch || shot === "mobile") && (input.steerMode === "slide" || shot === "mobile") ? " show" : ""}`,
    id: "steer-bar",
    "data-testid": "steer-bar",
  });
  steerBar.append(el("span", { class: "steer-hint", text: "滑動轉向" }), el("div", { class: "steer-knob" }));

  const count = el("div", { class: "countdown hidden", id: "countdown" });
  const banner = el("div", { class: "banner hidden", id: "banner" });
  const toast = el("div", { class: "toast hidden", id: "toast", "data-testid": "toast" });
  const lines = el("div", { class: "speedlines", id: "speedlines" });
  root.append(canvas, road, warn, actions, settingsPop, speedo, tools, touch, steerBar, count, banner, toast, lines, raceLegalFooter());
  input.bindTouch(touch);
  input.bindAnalog(steerBar);
  return root;
}

function showPodium(rows: Array<{ nickname: string; totalMs: number; place: number }>) {
  const banner = document.getElementById("banner");
  if (!banner) return;
  banner.classList.remove("hidden");
  banner.replaceChildren();
  const mode = modeById(state.modeId);
  banner.append(el("b", { text: "完賽" }));
  for (const r of rows) {
    const line = el("div");
    let extra = "";
    if (mode.medals) {
      const medal = medalFor(r.totalMs, mode.medals);
      extra = medal === "gold" ? " · 金牌" : medal === "silver" ? " · 銀牌" : medal === "bronze" ? " · 銅牌" : "";
    }
    line.textContent = `${r.place}. ${r.nickname}  ${(r.totalMs / 1000).toFixed(2)}s${extra}`;
    banner.append(line);
  }
  const again = el("button", { class: "primary", text: "再來一局" });
  again.addEventListener("click", () => {
    if (state.single) void startSingle();
    else mp.playAgain();
  });
  banner.append(again);
}

async function startSingle() {
  await audio.unlock();
  state.single = true;
  beginRace(state.modeId !== "freeroam");
}

function beginRace(withCountdown: boolean) {
  state.screen = "race";
  if (shot === "night") state.modeId = "freeroam";
  if (shot === "roundabout" || shot === "mobile") state.modeId = "freeroam";
  state.track = buildTrack(state.modeId);
  state.car = createCar(state.track);
  state.lap = createLapState();
  state.finished = false;
  state.recorder = createRecorder();
  state.ghost = loadGhost();
  state.discovered = new Set();
  raceStarted = !withCountdown;
  state.startedAt = performance.now();
  stateSender.reset();
  camera = createFollowCamera(state.car, state.cameraPreset);
  const gv = ensureView();
  gv.setTrack(state.track);
  lastRallyKey = "";
  ui.replaceChildren(hud(), licensesModal());
  if (shot === "roundabout") {
    state.car.x = LANDMARKS.roundabout.x + 18;
    state.car.y = LANDMARKS.roundabout.y - 8;
    state.car.headingDeg = 70;
    camera = createFollowCamera(state.car, "chase");
    camera.height = 6.4;
    camera.distance = 13;
  }
  if (shot === "night") {
    state.theme = "night";
    gv.setTheme("night");
    camera = createFollowCamera(state.car, "chase");
  }
  if (withCountdown) {
    state.countdown = 3;
    const tick = () => {
      const node = document.getElementById("countdown");
      if (!node) return;
      node.classList.remove("hidden");
      node.textContent = state.countdown > 0 ? String(state.countdown) : "GO";
      audio.countdown(state.countdown);
      if (state.countdown <= 0) {
        raceStarted = true;
        state.startedAt = performance.now();
        setTimeout(() => node.classList.add("hidden"), 500);
        return;
      }
      state.countdown -= 1;
      setTimeout(tick, 1000);
    };
    tick();
  }
}

function updateHud(now: number) {
  const speed = document.getElementById("hud-speed");
  const lap = document.getElementById("hud-lap");
  const time = document.getElementById("hud-time");
  const nitro = document.getElementById("hud-nitro");
  const rpm = document.getElementById("hud-rpm");
  const road = document.getElementById("road-name");
  if (speed) setText(speed, String(Math.round(speedKmh(state.car))));
  if (time) setText(time, ((now - state.startedAt) / 1000).toFixed(2));
  if (nitro) nitro.style.width = `${Math.round(state.car.nitro * 100)}%`;
  if (rpm) rpm.style.width = `${Math.round(rpmOf(state.car) * 100)}%`;
  if (road) setText(road, nearestNamedRoad(state.car));
  if (lap) {
    if (state.track.kind === "freeroam") setText(lap, `探索 ${state.discovered.size}/4`);
    else if (state.track.kind === "checkpoints") setText(lap, `檢查點 ${Math.min(state.lap.nextCheckpoint, 14)}/14`);
    else setText(lap, `圈數 ${Math.min(state.lap.lap, state.track.laps)}/${state.track.laps}`);
  }
  const canvas = document.getElementById("minimap") as HTMLCanvasElement | null;
  if (canvas) {
    const actors = [
      { x: state.car.x, y: state.car.y, color: "#ffe066" },
      ...state.opponents.map((o) => ({ x: o.pose.x, y: o.pose.y, color: "#7bdff2" })),
    ];
    drawMinimap(canvas, state.track, actors, state.car.headingDeg);
  }
  updateRallyCallout();
  const lines = document.getElementById("speedlines");
  if (lines) lines.style.opacity = state.car.boosting ? "0.85" : "0";
}

function updateRallyCallout() {
  const node = document.getElementById("rally-callout");
  if (!node) return;
  if (state.track.kind === "freeroam") {
    node.classList.add("hidden");
    return;
  }
  const here = closestOnTrack(state.track, state.car);
  const callout = computeRallyCallout(state.track, here.s, detectMajorCorners(state.track));
  if (!callout || !callout.visible) {
    node.classList.add("hidden");
    lastRallyKey = "hidden";
    return;
  }
  const labelText = `${callout.icon} ${callout.label} ${callout.distanceM}m`;
  node.classList.remove("hidden");
  if (labelText !== lastRallyKey) {
    setText(node, labelText);
    lastRallyKey = labelText;
  }
}

function checkLandmarks() {
  if (state.track.kind !== "freeroam") return;
  for (const lm of Object.values(LANDMARKS)) {
    if (state.discovered.has(lm.id)) continue;
    if (dist(state.car, lm) < 42) {
      state.discovered.add(lm.id);
      showToast(`地標探索打卡 · ${lm.name}`);
      audio.checkpoint();
    }
  }
}

function loop(ts: number) {
  requestAnimationFrame(loop);
  if (state.screen !== "race" || !view || !camera) {
    lastTs = ts;
    if (view) {
      view.stepTraffic(0.016);
      view.render(
        camera ?? createFollowCamera(createCar(buildTrack("freeroam"))),
        ts,
        0,
        1,
        null,
      );
    }
    return;
  }
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  if (input.consumeReset()) state.car = resetCar(state.track, state.car);
  if (input.consumeCamera()) {
    state.cameraPreset = cycleCamera(state.cameraPreset);
    camera = createFollowCamera(state.car, state.cameraPreset);
  }
  view.stepTraffic(dt);
  if (raceStarted && !state.finished) {
    const controls = input.read();
    if (shot === "night") {
      controls.throttle = 1;
      controls.drift = true;
      controls.nitro = true;
      controls.steer = 0.55;
    }
    const prevCp = state.lap.nextCheckpoint;
    const prevLap = state.lap.lap;
    state.car = stepCar(state.track, state.car, controls, dt, view.trafficCars);
    if (!isShortcutAttempt(state.track, state.lap, state.car)) {
      state.lap = updateLapState(state.track, state.lap, state.car);
    }
    if (state.lap.nextCheckpoint !== prevCp) audio.checkpoint();
    if (state.lap.lap !== prevLap) audio.lap();
    const overtake = view.checkOvertake(state.car);
    if (overtake) {
      state.car = refillNitro(state.car, 0.12);
      showToast("超車！");
    }
    checkLandmarks();
    if (state.car.drifting) {
      audio.drift();
      view.fx.spawnSmoke(state.car.x, state.car.y);
      view.fx.addSkid(state.car.x, state.car.y, state.car.headingDeg);
    }
    if (state.car.boosting) audio.nitro();
    if (state.car.spark) view.fx.spawnSpark(state.car.x, state.car.y);
    view.fx.tick(dt);
    state.recorder.push(ts - state.startedAt, state.car.x, state.car.y, state.car.headingDeg);
    if (state.lap.finished) {
      state.finished = true;
      audio.finish();
      const totalMs = ts - state.startedAt;
      const rec = state.recorder.finish(state.lastLapMs || totalMs, totalMs);
      if (state.single && state.track.kind !== "freeroam") saveGhostIfBest(rec);
      showPodium([{ nickname: currentNickname() ?? "玩家", totalMs, place: 1 }]);
    }
    if (!state.single && stateSender.shouldSend(ts, state.lap.finished)) sendRaceState(ts, state.lap.finished);
  }
  const poses: Array<{
    id: string;
    carId: CarId;
    x: number;
    y: number;
    headingDeg: number;
    ghost?: boolean;
    boosting: boolean;
    drifting: boolean;
    steer: number;
    speed: number;
    brake: boolean;
  }> = [
    {
      id: "me",
      carId: state.carId,
      x: state.car.x,
      y: state.car.y,
      headingDeg: state.car.headingDeg,
      boosting: state.car.boosting,
      drifting: state.car.drifting,
      steer: state.car.steerCurrent,
      speed: state.car.speed,
      brake: input.read().brake > 0,
    },
  ];
  const renderTime = Date.now() - 100;
  for (const o of state.opponents) {
    const sample = snapshots.sample(o.id, renderTime) ?? o.pose;
    poses.push({
      id: o.id,
      carId: o.carId,
      x: sample.x,
      y: sample.y,
      headingDeg: sample.headingDeg,
      boosting: false,
      drifting: false,
      steer: 0,
      speed: "speed" in sample ? sample.speed : 0,
      brake: false,
    });
  }
  if (state.single && state.ghost && raceStarted && state.track.kind !== "freeroam") {
    const g = sampleGhost(state.ghost, ts - state.startedAt);
    if (g) {
      poses.push({
        id: "ghost",
        carId: state.carId,
        x: g.x,
        y: g.y,
        headingDeg: g.headingDeg,
        ghost: true,
        boosting: false,
        drifting: false,
        steer: 0,
        speed: 0,
        brake: false,
      });
    }
  }
  view.syncActors(poses, dt);
  camera = stepFollowCamera(camera, state.car, dt, state.car.boosting);
  const next = state.track.checkpoints.find((c) => c.id === state.lap.nextCheckpoint) ?? null;
  const carS = state.track.nodes.length > 1 ? closestOnTrack(state.track, state.car).s : 0;
  view.render(camera, ts, carS, state.lap.nextCheckpoint, next);
  updateHud(ts);
  (window as unknown as { __JIALI_DEBUG__?: unknown }).__JIALI_DEBUG__ = {
    screen: state.screen,
    modeId: state.modeId,
    nextCheckpoint: state.lap.nextCheckpoint,
    traffic: view.trafficCars.map((c) => ({ x: c.x, y: c.y, speed: c.speed })),
    car: { x: state.car.x, y: state.car.y, headingDeg: state.car.headingDeg },
  };
}

async function boot() {
  ensureView();
  renderHome();
  mp.connect();
  if (shot === "roundabout" || shot === "night" || shot === "mobile") {
    state.nickname = "鏡頭";
    if (shot === "mobile") state.modeId = "freeroam";
    beginRace(false);
    raceStarted = true;
  }
  requestAnimationFrame(loop);
}

void boot();
