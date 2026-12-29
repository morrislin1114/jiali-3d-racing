import "./style.css";
import "maplibre-gl/dist/maplibre-gl.css";
import { CARS, carById, type CarId } from "./game/cars";
import {
  applyCameraPreset,
  CAMERA_PRESETS,
  createFollowCamera,
  DEFAULT_CAMERA_PRESET,
  effectiveCameraZoom,
  nudgeCameraZoom,
  stepFollowCamera,
  type CameraPresetId,
  type FollowCameraState,
} from "./game/camera";
import { createRecorder, loadGhost, sampleGhost, saveGhostIfBest, type GhostRecord } from "./game/ghost";
import { nicknameWarning, sanitizeNickname } from "./game/nickname";
import {
  createCar,
  resetCar,
  speedKmh,
  stepCar,
  type CarState,
} from "./game/physics";
import { SnapshotBuffer } from "./game/interpolate";
import {
  buildTrack,
  closestOnTrack,
  createLapState,
  isShortcutAttempt,
  updateLapState,
  type LapState,
} from "./game/track";
import { createStateSender } from "./game/finishSend";
import { GameAudio } from "./audio/sfx";
import { bindCameraGestures } from "./input/cameraInput";
import { InputController } from "./input/controls";
import { computeRallyCallout, detectMajorCorners } from "./game/turnGuidance";
import { applySky, createRaceMap } from "./map/createMap";
import { basemapToggleLabel } from "./map/basemapManager";
import { LIGHTS, nextLight, type LightPreset } from "./map/lighting";
import { ThreeRaceLayer } from "./map/threeLayer";
import { MultiplayerClient, type LobbyPlayer } from "./net/client";
import { el, setText } from "./ui/dom";
import {
  DISCLAIMERS,
  osmAttributionText,
  raceFooterBasemapText,
  STREETVIEW_LINK_TEXT,
  STREETVIEW_URL,
} from "./ui/legal";
import { drawMinimap } from "./ui/minimap";

const track = buildTrack();
const majorCorners = detectMajorCorners(track);
const audio = new GameAudio();
const input = new InputController();
const params = new URLSearchParams(location.search);
const forceOffline = params.get("offline") === "1";

type Mode = "home" | "lobby" | "race";

const state = {
  mode: "home" as Mode,
  nickname: "玩家",
  carId: "saltwind" as CarId,
  light: "day" as LightPreset,
  single: true,
  racing: false,
  countdown: 0,
  car: createCar(track),
  lap: createLapState() as LapState,
  startedAt: 0,
  lapStartedAt: 0,
  lastLapMs: 0,
  opponents: [] as Array<{ id: string; nickname: string; carId: CarId; pose: CarState; lap: number }>,
  ghost: loadGhost() as GhostRecord | null,
  recorder: createRecorder(),
  finished: false,
  usedFallback: forceOffline,
  cameraPreset: DEFAULT_CAMERA_PRESET as CameraPresetId,
};

const app = document.querySelector<HTMLDivElement>("#app")!;
const mapEl = el("div", { id: "map" });
const ui = el("div", { id: "ui-root" });
app.append(mapEl, ui);

function raceLegalFooter() {
  const footer = el("footer", { class: "legal-footer", "data-testid": "legal-footer" });
  const rating = el("span", { class: "rating", text: DISCLAIMERS.rating, "data-testid": "rating" });
  const sep1 = document.createTextNode("｜");
  const basemapLabel = document.createTextNode("底圖：");
  const nlsc = el("a", {
    href: DISCLAIMERS.nlscUrl,
    target: "_blank",
    rel: "noopener noreferrer",
    "data-testid": "nlsc-attr",
  });
  nlsc.textContent = "內政部國土測繪中心（NLSC）";
  const amp = document.createTextNode("＆ ");
  const osm = el("a", {
    href: DISCLAIMERS.osmCopyrightUrl,
    target: "_blank",
    rel: "noopener noreferrer",
    "data-testid": "osm-attr",
  });
  osm.textContent = osmAttributionText();
  const sep2 = document.createTextNode("｜");
  const more = el("button", { class: "race-legal-link", text: "免責・授權・下架", "data-testid": "open-race-legal" });
  more.addEventListener("click", () => openLicenses());
  footer.append(rating, sep1, basemapLabel, nlsc, amp, osm, sep2, more);
  footer.dataset.basemapCopy = raceFooterBasemapText();
  return footer;
}

function legalFooter() {
  const footer = el("footer", { class: "legal-footer", "data-testid": "legal-footer" });
  const rating = el("div");
  rating.append(el("span", { class: "rating", text: DISCLAIMERS.rating, "data-testid": "rating" }));
  rating.append(document.createTextNode("虛構娛樂作品"));
  const traffic = el("p", { text: DISCLAIMERS.traffic, "data-testid": "disclaimer-traffic" });
  const unofficial = el("p", { text: DISCLAIMERS.unofficial, "data-testid": "disclaimer-unofficial" });
  const license = el("p", { text: DISCLAIMERS.license, "data-testid": "disclaimer-license" });
  const contact = el("p", { "data-testid": "disclaimer-contact" });
  contact.append(document.createTextNode(`${DISCLAIMERS.contactLabel}：`));
  const a = el("a", { href: DISCLAIMERS.contactUrl, target: "_blank", rel: "noreferrer" });
  a.textContent = DISCLAIMERS.contactUrl;
  contact.append(a);
  const osm = el("p", { "data-testid": "osm-attr" });
  const osmLink = el("a", {
    href: "https://www.openstreetmap.org/copyright",
    target: "_blank",
    rel: "noreferrer",
  });
  osmLink.textContent = osmAttributionText();
  osm.append(osmLink);
  const nlsc = el("p", { "data-testid": "nlsc-attr" });
  const nlscLink = el("a", { href: DISCLAIMERS.nlscUrl, target: "_blank", rel: "noreferrer" });
  nlscLink.textContent = DISCLAIMERS.nlscSource;
  nlsc.append(nlscLink);
  footer.append(rating, traffic, unofficial, license, nlsc, contact, osm);
  return footer;
}

function streetViewLink() {
  const a = el("a", {
    class: "streetview-link",
    href: STREETVIEW_URL,
    target: "_blank",
    rel: "noopener noreferrer",
    "data-testid": "streetview-link",
  });
  a.textContent = STREETVIEW_LINK_TEXT;
  return a;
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
  card.append(el("p", { text: DISCLAIMERS.nlscSource, "data-testid": "disclaimer-nlsc-source" }));
  card.append(el("p", { text: DISCLAIMERS.nlscUnofficial, "data-testid": "disclaimer-nlsc-unofficial" }));
  card.append(el("p", { text: DISCLAIMERS.nlscStreaming, "data-testid": "disclaimer-nlsc-stream" }));
  const odbl = el("p");
  odbl.append(document.createTextNode("ODbL 1.0："));
  const odblLink = el("a", { href: DISCLAIMERS.odblUrl, target: "_blank", rel: "noreferrer" });
  odblLink.textContent = DISCLAIMERS.odblUrl;
  odbl.append(odblLink);
  card.append(odbl);
  card.append(el("p", { text: "線上向量圖磚由 OpenFreeMap 提供，資料來源為 OpenStreetMap contributors。" }));
  card.append(el("p", { text: "MapLibre GL JS — BSD-3-Clause License" }));
  card.append(
    el("p", {
      text: "Copyright (c) 2020-2026 MapLibre contributors. Redistribution and use in source and binary forms, with or without modification, are permitted provided that copyright notice and disclaimer are retained.",
    }),
  );
  card.append(
    el("p", {
      text: "BSD-3-Clause non-endorsement: Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.",
    }),
  );
  card.append(el("p", { text: "Three.js — MIT License" }));
  card.append(
    el("p", {
      text: "Copyright © 2010-2026 three.js authors. Permission is hereby granted, free of charge, to any person obtaining a copy of this software to deal in the Software without restriction, including the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies.",
    }),
  );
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
let threeLayer: ThreeRaceLayer | null = null;
let mapHandle: Awaited<ReturnType<typeof createRaceMap>> | null = null;
let lastTs = 0;
let raceStarted = false;
let camera: FollowCameraState = createFollowCamera(createCar(track), track.origin);
let cameraGesturesBound = false;
let basemapToastTimer = 0;
let lastRallyKey = "";
let mapReady: Promise<void> | null = null;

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
    lap: state.lap.lap,
    nextCheckpoint: state.lap.nextCheckpoint,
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
    if (state.mode !== "race") {
      state.single = false;
      beginRace(false);
      raceStarted = false;
    }
    showCountdown(n);
  },
  onRaceStart: () => {
    if (state.mode !== "race") {
      state.single = false;
      beginRace(false);
    }
    raceStarted = true;
    state.startedAt = performance.now();
    state.lapStartedAt = state.startedAt;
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
        const carId = (c.carId === "saltwind" || c.carId === "cane" || c.carId === "nightmarket"
          ? c.carId
          : known?.carId) as typeof state.carId | undefined;
        return {
          id: c.id,
          nickname: c.nickname || known?.nickname || "玩家",
          carId: carId ?? "cane",
          pose: {
            x: c.x,
            y: c.y,
            headingDeg: c.headingDeg,
            speed: c.speed,
            nitro: 0,
            drifting: false,
            boosting: false,
            steerCurrent: 0,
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
  state.mode = "home";
  ui.replaceChildren();
  const home = el("div", { class: "home", "data-testid": "home" });
  const inner = el("div", { class: "home-inner" });
  inner.append(el("h1", { text: "台南佳里實景 3D 賽車" }));
  inner.append(el("p", { class: "subtitle", text: "虛構街景巡航 · 單人幽靈車 · 2–4 人房間競速" }));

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
  ident.append(el("p", { text: "選擇原創虛構賽車" }), cars);
  inner.append(ident);

  const modes = el("div", { class: "card" });
  const sp = el("button", { class: "mode-btn", text: "單人計時賽 + 幽靈車", "data-testid": "start-single" });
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
  modes.append(el("div", { class: "row" }, [sp, create, joinCode, join, about]));
  modes.append(streetViewLink());
  modes.append(netStatus);
  inner.append(modes);
  home.append(inner, legalFooter());
  ui.append(home, licensesModal());
}

function renderLobby(room: { code: string; hostId: string; players: LobbyPlayer[]; you: string }) {
  state.mode = "lobby";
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
  const copy = el("button", { class: "primary", text: "一鍵複製邀請連結" });
  copy.addEventListener("click", async () => {
    const url = `${location.origin}${location.pathname}?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      copy.textContent = "已複製邀請連結";
    } catch {
      copy.textContent = url;
    }
  });
  inner.append(copy);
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
  inner.append(streetViewLink());
  lobby.append(inner, legalFooter());
  ui.append(lobby, licensesModal());
}

function hud() {
  const root = el("div", { class: "hud", "data-testid": "hud" });
  const stack = el("div", { class: "hud-stack" });
  const top = el("div", { class: "hud-top", "data-testid": "hud-top" });
  const speed = el("div", { class: "stat" });
  speed.append(el("span", { text: "速度" }), el("b", { id: "hud-speed", text: "0" }));
  const lap = el("div", { class: "stat" });
  lap.append(el("span", { text: "圈數" }), el("b", { id: "hud-lap", text: "1/2" }));
  const pos = el("div", { class: "stat" });
  pos.append(el("span", { text: "位置" }), el("b", { id: "hud-pos", text: "1" }));
  const time = el("div", { class: "stat" });
  time.append(el("span", { text: "時間" }), el("b", { id: "hud-time", text: "0.00" }));
  const nitro = el("div", { class: "stat nitro-stat" });
  nitro.append(el("span", { text: "氮氣" }));
  const bar = el("div", { class: "nitro" });
  bar.append(el("span", { id: "hud-nitro" }));
  nitro.append(bar);
  const hudActions = el("div", { class: "hud-actions" });
  const settingsBtn = el("button", {
    id: "settings-btn",
    class: "icon-btn",
    "data-testid": "settings-toggle",
    "aria-expanded": "false",
    "aria-label": "設定",
    text: "⚙️ 設定",
  });
  const mute = el("button", {
    id: "mute-btn",
    class: "icon-btn",
    "data-testid": "mute-toggle",
    "aria-label": "靜音",
    text: "🔊",
  });
  mute.addEventListener("click", () => {
    audio.setMuted(!audio.muted);
    mute.textContent = audio.muted ? "🔇" : "🔊";
    mute.setAttribute("aria-label", audio.muted ? "取消靜音" : "靜音");
  });
  hudActions.append(settingsBtn, mute);
  top.append(speed, lap, pos, time, nitro, hudActions);

  const settingsPop = el("div", {
    class: "settings-pop hidden",
    "data-testid": "settings-pop",
  });
  const lightBtn = el("button", { id: "light-btn", "data-testid": "light-cycle", text: LIGHTS[state.light].label });
  lightBtn.addEventListener("click", () => {
    state.light = nextLight(state.light);
    lightBtn.textContent = LIGHTS[state.light].label;
    threeLayer?.applyLight(state.light);
    if (mapHandle) applySky(mapHandle.map, state.light);
  });
  const auto = el("button", {
    id: "auto-btn",
    "data-testid": "auto-accel",
    text: input.autoAccel ? "自動加速：開" : "自動加速：關",
  });
  auto.addEventListener("click", () => {
    input.autoAccel = !input.autoAccel;
    auto.textContent = input.autoAccel ? "自動加速：開" : "自動加速：關";
  });
  const align = el("button", {
    id: "align-btn",
    "data-testid": "auto-align",
    text: input.autoAlign ? "彎道輔助：開" : "彎道輔助：關",
  });
  align.addEventListener("click", () => {
    input.autoAlign = !input.autoAlign;
    align.textContent = input.autoAlign ? "彎道輔助：開" : "彎道輔助：關";
  });
  const modeBtn = el("button", {
    id: "steer-mode-btn",
    "data-testid": "steer-mode",
    text: input.steerMode === "slide" ? "滑動方向盤" : "加大左右按鍵",
  });
  const basemapBtn = el("button", {
    id: "basemap-btn",
    "data-testid": "basemap-toggle",
    text: mapHandle ? basemapToggleLabel(mapHandle.getBasemapState()) : "底圖：航照實景",
  });
  basemapBtn.addEventListener("click", () => {
    if (!mapHandle) return;
    const next = mapHandle.toggleBasemap();
    basemapBtn.textContent = basemapToggleLabel(next);
    const hud = document.querySelector<HTMLElement>("[data-testid='hud']");
    if (hud) hud.dataset.basemap = next.current;
  });
  settingsPop.append(lightBtn, auto, align, basemapBtn);
  if (input.isTouch) settingsPop.append(modeBtn);

  const setSettingsOpen = (open: boolean) => {
    settingsPop.classList.toggle("hidden", !open);
    settingsBtn.setAttribute("aria-expanded", open ? "true" : "false");
    settingsBtn.classList.toggle("active", open);
  };
  settingsBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    setSettingsOpen(settingsBtn.getAttribute("aria-expanded") !== "true");
  });
  settingsPop.addEventListener("click", (e) => e.stopPropagation());
  const onDocPointer = (e: PointerEvent) => {
    if (!settingsBtn.isConnected) {
      document.removeEventListener("pointerdown", onDocPointer);
      return;
    }
    if (settingsPop.classList.contains("hidden")) return;
    const target = e.target as Node | null;
    if (target && (settingsPop.contains(target) || settingsBtn.contains(target))) return;
    setSettingsOpen(false);
  };
  document.addEventListener("pointerdown", onDocPointer);

  const tools = el("div", { class: "race-tools" });
  const resetBtn = el("button", { id: "reset-btn", "data-testid": "reset-track", text: "回賽道" });
  resetBtn.addEventListener("click", () => input.queueReset());
  tools.append(resetBtn);

  const camBar = el("div", { class: "cam-bar", "data-testid": "camera-presets" });
  (["overhead", "chase", "street"] as CameraPresetId[]).forEach((id) => {
    const preset = CAMERA_PRESETS[id];
    const btn = el("button", {
      "data-testid": `cam-${id}`,
      text: preset.label,
      class: camera.presetId === id ? "active" : "",
    });
    btn.addEventListener("click", () => {
      camera = applyCameraPreset(camera, id);
      state.cameraPreset = id;
      syncCameraHud();
    });
    camBar.append(btn);
  });
  const zoomBtns = el("div", { class: "zoom-btns" });
  const zoomIn = el("button", { "data-testid": "zoom-in", text: "＋" });
  const zoomOut = el("button", { "data-testid": "zoom-out", text: "－" });
  zoomIn.addEventListener("click", () => {
    camera = nudgeCameraZoom(camera, 0.25);
    syncCameraHud();
  });
  zoomOut.addEventListener("click", () => {
    camera = nudgeCameraZoom(camera, -0.25);
    syncCameraHud();
  });
  zoomBtns.append(zoomIn, zoomOut);
  const camRow = el("div", { class: "cam-row" });
  camRow.append(camBar, zoomBtns);
  stack.append(top, camRow);

  const canvas = el("canvas", { class: "minimap", id: "minimap", width: "132", height: "132" }) as HTMLCanvasElement;
  const touchClass = `touch${input.isTouch ? " show" : ""}${input.steerMode === "buttons" ? " buttons-lg" : ""}`;
  const touch = el("div", { class: touchClass, id: "touch" });
  const left = el("div", { class: "cluster steer-buttons" });
  left.append(
    el("button", { "data-touch": "left", text: "左" }),
    el("button", { "data-touch": "right", text: "右" }),
  );
  const right = el("div", { class: "cluster" });
  right.append(
    el("button", { "data-touch": "drift", text: "漂移" }),
    el("button", { "data-touch": "nitro", text: "氮氣" }),
    el("button", { "data-touch": "brake", text: "煞車" }),
  );
  touch.append(left, right);
  const steerBar = el("div", {
    class: `steer-bar${input.isTouch && input.steerMode === "slide" ? " show" : ""}`,
    id: "steer-bar",
    "data-testid": "steer-bar",
  });
  steerBar.append(el("span", { text: "滑動方向盤" }), el("div", { class: "steer-knob" }));
  modeBtn.addEventListener("click", () => {
    input.steerMode = input.steerMode === "slide" ? "buttons" : "slide";
    input.analogSteer = 0;
    modeBtn.textContent = input.steerMode === "slide" ? "滑動方向盤" : "加大左右按鍵";
    steerBar.classList.toggle("show", input.isTouch && input.steerMode === "slide");
    touch.classList.toggle("buttons-lg", input.steerMode === "buttons");
    left.style.display = input.steerMode === "slide" && input.isTouch ? "none" : "flex";
  });
  if (input.steerMode === "slide" && input.isTouch) left.style.display = "none";

  const count = el("div", { class: "countdown hidden", id: "countdown" });
  const banner = el("div", { class: "banner hidden", id: "banner" });
  const rally = el("div", { class: "rally-callout turn-callout hidden", id: "rally-callout", "data-testid": "rally-callout" });
  const toast = el("div", { class: "basemap-toast hidden", id: "basemap-toast", "data-testid": "basemap-toast" });
  root.dataset.cameraPreset = camera.presetId;
  root.dataset.zoom = camera.zoom.toFixed(2);
  root.dataset.pitch = camera.pitch.toFixed(1);
  root.dataset.basemap = mapHandle?.getBasemapState().current ?? (forceOffline ? "offline" : "nlsc");
  root.append(stack, settingsPop, tools, canvas, touch, steerBar, count, banner, rally, toast, raceLegalFooter());
  input.bindTouch(touch);
  input.bindAnalog(steerBar);
  return root;
}

function syncCameraHud() {
  const hud = document.querySelector<HTMLElement>("[data-testid='hud']");
  if (!hud) return;
  hud.dataset.cameraPreset = camera.presetId;
  hud.dataset.zoom = camera.zoom.toFixed(2);
  hud.dataset.pitch = camera.pitch.toFixed(1);
  hud.querySelectorAll<HTMLButtonElement>("[data-testid^='cam-']").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.testid === `cam-${camera.presetId}`);
  });
}

function showPodium(rows: Array<{ nickname: string; totalMs: number; place: number }>) {
  const banner = document.getElementById("banner");
  if (!banner) return;
  banner.classList.remove("hidden");
  banner.replaceChildren();
  banner.append(el("b", { text: "完賽 podium" }));
  for (const r of rows) {
    const line = el("div");
    line.textContent = `${r.place}. ${r.nickname}  ${(r.totalMs / 1000).toFixed(2)}s`;
    banner.append(line);
  }
  const again = el("button", { class: "primary", text: "再來一局" });
  again.addEventListener("click", () => {
    if (state.single) void startSingle();
    else mp.playAgain();
  });
  banner.append(again);
  banner.append(streetViewLink());
}

async function ensureMap() {
  if (!mapReady) {
    mapReady = (async () => {
      mapHandle = await createRaceMap(mapEl, forceOffline);
      await finishMapSetup();
    })();
  }
  await mapReady;
}

async function finishMapSetup() {
  if (!mapHandle) return;
  state.usedFallback = mapHandle.usedFallback;
  threeLayer = new ThreeRaceLayer(track);
  mapHandle.map.addLayer(threeLayer.layer);
  applySky(mapHandle.map, state.light);
  mapHandle.onBasemapChange((next, toastText) => {
    const hud = document.querySelector<HTMLElement>("[data-testid='hud']");
    if (hud) hud.dataset.basemap = next.current;
    const btn = document.querySelector<HTMLButtonElement>("[data-testid='basemap-toggle']");
    if (btn) btn.textContent = basemapToggleLabel(next);
    if (toastText) showBasemapToast(toastText);
  });
  if (!cameraGesturesBound) {
    bindCameraGestures(
      mapEl,
      () => camera,
      (next) => {
        camera = next;
        syncCameraHud();
      },
    );
    cameraGesturesBound = true;
  }
}

async function startSingle() {
  await audio.unlock();
  await ensureMap();
  state.single = true;
  beginRace(true);
}

function beginRace(withCountdown: boolean) {
  state.mode = "race";
  state.car = createCar(track);
  state.lap = createLapState();
  state.finished = false;
  state.recorder = createRecorder();
  state.ghost = loadGhost();
  raceStarted = false;
  state.startedAt = performance.now();
  state.lapStartedAt = state.startedAt;
  stateSender.reset();
  camera = createFollowCamera(state.car, track.origin, state.cameraPreset);
  threeLayer?.clearRaceFx();
  lastRallyKey = "";
  ui.replaceChildren(hud(), licensesModal());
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
        state.lapStartedAt = state.startedAt;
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
  const pos = document.getElementById("hud-pos");
  const time = document.getElementById("hud-time");
  const nitro = document.getElementById("hud-nitro");
  if (speed) setText(speed, String(Math.round(speedKmh(state.car))));
  if (lap) setText(lap, `${Math.min(state.lap.lap, track.laps)}/${track.laps}`);
  if (time) setText(time, ((now - state.startedAt) / 1000).toFixed(2));
  if (nitro) nitro.style.width = `${Math.round(state.car.nitro * 100)}%`;
  const ranking = 1 + state.opponents.filter((o) => o.lap > state.lap.lap).length;
  if (pos) setText(pos, String(ranking));
  const canvas = document.getElementById("minimap") as HTMLCanvasElement | null;
  if (canvas) {
    const actors: Array<{ x: number; y: number; color: string; ghost?: boolean }> = [
      { x: state.car.x, y: state.car.y, color: "#ffe066" },
      ...state.opponents.map((o) => ({ x: o.pose.x, y: o.pose.y, color: "#7bdff2" })),
    ];
    if (state.single && state.ghost) {
      const g = sampleGhost(state.ghost, now - state.startedAt);
      if (g) actors.push({ x: g.x, y: g.y, color: "#ffffff", ghost: true });
    }
    drawMinimap(canvas, track, actors);
  }
  updateRallyCallout();
}

function updateRallyCallout() {
  const node = document.getElementById("rally-callout");
  if (!node) return;
  const here = closestOnTrack(track, state.car);
  const callout = computeRallyCallout(track, here.s, majorCorners);
  if (!callout || !callout.visible) {
    if (lastRallyKey !== "hidden") {
      node.classList.add("hidden");
      node.style.opacity = "0";
      lastRallyKey = "hidden";
    }
    return;
  }
  const labelText = `${callout.label} ${callout.distanceM}m`;
  const key = `visible|${callout.direction}|${callout.severity}|${labelText}`;
  node.style.opacity = String(Math.max(0.92, callout.opacity));
  if (key === lastRallyKey) return;
  lastRallyKey = key;
  node.classList.remove("hidden");
  node.dataset.direction = callout.direction;
  node.dataset.severity = callout.severity;
  node.dataset.distance = String(callout.distanceM);
  node.replaceChildren();
  const icon = el("span", { class: "turn-callout-icon" });
  icon.textContent = callout.icon;
  const label = el("span", { class: "turn-callout-label" });
  label.textContent = labelText;
  node.append(icon, label);
}

function showBasemapToast(text: string) {
  const node = document.getElementById("basemap-toast");
  if (!node) return;
  if (basemapToastTimer) window.clearTimeout(basemapToastTimer);
  setText(node, text);
  node.classList.remove("hidden");
  basemapToastTimer = window.setTimeout(() => {
    node.classList.add("hidden");
    basemapToastTimer = 0;
  }, 3200);
}

function followCamera(dt: number) {
  if (!mapHandle) return;
  camera = stepFollowCamera(camera, state.car, track.origin, dt);
  const street = camera.presetId === "street";
  mapHandle.map.jumpTo({
    center: [camera.lng, camera.lat],
    bearing: camera.bearing,
    pitch: camera.pitch,
    zoom: effectiveCameraZoom(camera),
    padding: street ? { top: 16, bottom: 168, left: 0, right: 0 } : { top: 0, bottom: 0, left: 0, right: 0 },
  });
  syncCameraHud();
}

function loop(ts: number) {
  requestAnimationFrame(loop);
  if (state.mode !== "race" || !threeLayer) {
    lastTs = ts;
    return;
  }
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  if (input.consumeReset()) state.car = resetCar(track, state.car);
  if (raceStarted && !state.finished) {
    const controls = input.read();
    const prevLap = state.lap.lap;
    state.car = stepCar(track, state.car, controls, dt, { autoAlign: input.autoAlign });
    if (!isShortcutAttempt(track, state.lap, state.car)) {
      state.lap = updateLapState(track, state.lap, state.car);
    }
    const t = ts - state.startedAt;
    state.recorder.push(t, state.car.x, state.car.y, state.car.headingDeg);
    if (state.lap.lap !== prevLap) {
      state.lastLapMs = ts - state.lapStartedAt;
      state.lapStartedAt = ts;
      audio.lap();
    }
    if (state.car.drifting) audio.drift();
    if (state.car.boosting) audio.nitro();
    if (state.lap.finished) {
      state.finished = true;
      audio.finish();
      const totalMs = ts - state.startedAt;
      const rec = state.recorder.finish(state.lastLapMs || totalMs, totalMs);
      if (state.single) saveGhostIfBest(rec);
      showPodium([{ nickname: currentNickname() ?? "玩家", totalMs, place: 1 }]);
    }
    if (!state.single && stateSender.shouldSend(ts, state.lap.finished)) {
      sendRaceState(ts, state.lap.finished);
    }
  } else if (!state.single && state.finished && stateSender.shouldSend(ts, true)) {
    sendRaceState(ts, true);
  }
  const poses: Array<{
    id: string;
    carId: CarId;
    x: number;
    y: number;
    headingDeg: number;
    ghost?: boolean;
    boosting?: boolean;
    drifting?: boolean;
  }> = [
    {
      id: "me",
      carId: state.carId,
      x: state.car.x,
      y: state.car.y,
      headingDeg: state.car.headingDeg,
      boosting: state.car.boosting,
      drifting: state.car.drifting,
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
    });
  }
  if (state.single && state.ghost && raceStarted) {
    const g = sampleGhost(state.ghost, ts - state.startedAt);
    if (g) poses.push({ id: "ghost", carId: state.carId, x: g.x, y: g.y, headingDeg: g.headingDeg, ghost: true });
  }
  threeLayer.syncCars(poses);
  threeLayer.setActiveCheckpoint(state.lap.nextCheckpoint);
  threeLayer.updateGuidance(ts);
  audio.setEngine(state.car.speed, state.car.boosting, raceStarted && !state.finished);
  followCamera(dt);
  updateHud(ts);
}

async function boot() {
  renderHome();
  mp.connect();
  try {
    await ensureMap();
  } catch {
    state.usedFallback = true;
  }
  requestAnimationFrame(loop);
}

void boot();
