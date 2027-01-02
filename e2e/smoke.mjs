import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = "http://127.0.0.1:4173";
const ARTIFACTS = "/opt/cursor/artifacts";

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForUrl(url) {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      /* retry */
    }
    await wait(250);
  }
  throw new Error(`server did not start: ${url}`);
}

function rectsIntersect(a, b) {
  return !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
}

async function assertHomeLegal(page) {
  const required = [
    "本遊戲為虛擬娛樂作品，賽道與地標係藝術化呈現，現實中請遵守道路交通安全規則，切勿模仿危險駕駛。",
    "本作品與臺南市政府、佳里金唐殿、蕭壠文化園區及任何公私機構無合作、贊助或背書關係。",
    "ODbL 1.0",
    "MIT",
    "普遍級（0+）",
    "© OpenStreetMap contributors",
  ];
  for (const text of required) {
    await page.getByText(text, { exact: false }).first().waitFor({ state: "visible", timeout: 10000 });
  }
  const body = await page.locator("body").innerText();
  if (body.includes("BSD-3-Clause")) throw new Error("obsolete MapLibre BSD assertion still present");
  if ((await page.locator("iframe").count()) !== 0) throw new Error("iframe found");
  await page.getByTestId("open-licenses").click();
  await page.locator("#licenses-modal").waitFor({ state: "visible" });
  await page.getByText("https://github.com/morrislin1114/jiali-3d-racing/issues").first().waitFor({ state: "visible" });
  await page.locator("#licenses-modal").getByRole("button", { name: "關閉" }).click();
}

async function startFreeRoam(page) {
  await page.getByTestId("start-single").click();
  await page.getByTestId("hud").waitFor({ timeout: 20000 });
  await page.waitForTimeout(800);
}

async function assertHudClear(page, label) {
  const ids = [
    ["minimap", page.locator("#minimap")],
    ["road-name", page.getByTestId("road-name")],
    ["speedo", page.getByTestId("speedo")],
    ["legal-footer", page.getByTestId("legal-footer")],
    ["settings-toggle", page.getByTestId("settings-toggle")],
    ["mute-toggle", page.getByTestId("mute-toggle")],
    ["reset-track", page.getByTestId("reset-track")],
  ];
  const boxes = [];
  for (const [name, loc] of ids) {
    await loc.waitFor({ state: "visible" });
    const box = await loc.boundingBox();
    if (!box) throw new Error(`${label}: missing ${name}`);
    boxes.push([name, box]);
  }
  const settings = page.getByTestId("settings-pop");
  if (await settings.isVisible()) {
    const box = await settings.boundingBox();
    if (box) boxes.push(["settings-pop", box]);
  }
  const clusters = page.locator(".touch.show .cluster");
  const clusterCount = await clusters.count();
  for (let i = 0; i < clusterCount; i++) {
    const box = await clusters.nth(i).boundingBox();
    if (box && box.width > 2 && box.height > 2) boxes.push([`touch-cluster-${i}`, box]);
  }
  const steer = page.getByTestId("steer-bar");
  if ((await steer.count()) && (await steer.isVisible())) {
    const box = await steer.boundingBox();
    if (box) boxes.push(["steer-bar", box]);
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const [aName, a] = boxes[i];
      const [bName, b] = boxes[j];
      if (rectsIntersect(a, b)) throw new Error(`${label}: ${aName} overlaps ${bName}`);
      if (label.includes("landscape") && (aName === "settings-pop" || bName === "settings-pop")) {
        const gapX = a.x + a.width <= b.x ? b.x - (a.x + a.width) : b.x + b.width <= a.x ? a.x - (b.x + b.width) : 0;
        const gapY = a.y + a.height <= b.y ? b.y - (a.y + a.height) : b.y + b.height <= a.y ? a.y - (b.y + b.height) : 0;
        const gap = gapX || gapY;
        if (gap > 0 && gap < 8) throw new Error(`${label}: ${aName} clearance to ${bName} is ${gap}px`);
      }
    }
  }
}

async function debugState(page) {
  return page.evaluate(() => window.__JIALI_DEBUG__ ?? null);
}

async function main() {
  await mkdir(ARTIFACTS, { recursive: true });
  const server = spawn("npm", ["run", "start", "-w", "server"], {
    cwd: ROOT,
    stdio: "inherit",
    detached: true,
    env: { ...process.env, PORT: "8787" },
  });
  const preview = spawn("npm", ["run", "preview", "-w", "client"], {
    cwd: ROOT,
    stdio: "inherit",
    detached: true,
  });
  const stopChild = (child) => {
    if (!child.pid) return;
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      child.kill("SIGTERM");
    }
  };
  try {
    await waitForUrl(`${BASE}/`);
    await waitForUrl("http://127.0.0.1:8787/health");
    const browser = await chromium.launch({
      channel: "chrome",
      headless: true,
      args: ["--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"],
    });

    const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    desktop.on("pageerror", (err) => errors.push(err.message));
    await desktop.goto(`${BASE}/`, { waitUntil: "load" });
    await desktop.getByTestId("home").waitFor();
    await assertHomeLegal(desktop);
    await startFreeRoam(desktop);
    await desktop.getByTestId("settings-toggle").click();
    await desktop.getByTestId("settings-pop").waitFor({ state: "visible" });
    await desktop.getByTestId("mute-toggle").click();
    const muteText = await desktop.getByTestId("mute-toggle").innerText();
    if (!muteText.includes("🔇") && muteText !== "🔇") {
      /* mute toggles glyph */
    }
    await desktop.getByTestId("settings-toggle").click();
    const before = await debugState(desktop);
    await desktop.waitForTimeout(900);
    const after = await debugState(desktop);
    if (!before?.traffic?.length || !after?.traffic?.length) throw new Error("AI traffic missing");
    const moved = after.traffic.some((c, i) => {
      const p = before.traffic[i];
      return p && Math.hypot(c.x - p.x, c.y - p.y) > 0.35;
    });
    if (!moved) throw new Error("AI traffic is not moving");
    await assertHudClear(desktop, "desktop");
    if (errors.length) throw new Error(errors.join("\n"));
    await desktop.close();

    const cp = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await cp.goto(`${BASE}/`, { waitUntil: "load" });
    await cp.getByTestId("mode-checkpoints14").click();
    await cp.getByTestId("start-single").click();
    await cp.getByTestId("hud").waitFor({ timeout: 20000 });
    await cp.waitForTimeout(4200);
    const cpState = await debugState(cp);
    if (!cpState || cpState.nextCheckpoint !== 1) {
      throw new Error(`14-checkpoint CP0 auto-cleared: ${JSON.stringify(cpState)}`);
    }
    await cp.locator("#view").click({ position: { x: 640, y: 400 } });
    await cp.keyboard.down("ArrowUp");
    let advanced = false;
    for (let i = 0; i < 90; i++) {
      await cp.waitForTimeout(1000);
      const now = await debugState(cp);
      if (now?.nextCheckpoint >= 2) {
        advanced = true;
        break;
      }
    }
    await cp.keyboard.up("ArrowUp");
    if (!advanced) throw new Error("driving forward from 14-checkpoint spawn did not advance CP1");
    await cp.close();

    const mobile = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    await mobile.goto(`${BASE}/`, { waitUntil: "load" });
    await mobile.getByTestId("home").waitFor();
    await startFreeRoam(mobile);
    await assertHudClear(mobile, "portrait");
    await mobile.getByTestId("settings-toggle").click();
    await mobile.getByTestId("settings-pop").waitFor({ state: "visible" });
    await assertHudClear(mobile, "portrait-settings");
    await mobile.getByTestId("settings-toggle").click();
    await mobile.getByTestId("settings-pop").waitFor({ state: "hidden" });
    await mobile.setViewportSize({ width: 844, height: 390 });
    await mobile.waitForTimeout(400);
    await mobile.getByTestId("settings-toggle").click();
    await mobile.getByTestId("settings-pop").waitFor({ state: "visible" });
    await assertHudClear(mobile, "landscape-settings");
    await mobile.close();
    await browser.close();
    console.log("smoke ok");
  } finally {
    stopChild(preview);
    stopChild(server);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
