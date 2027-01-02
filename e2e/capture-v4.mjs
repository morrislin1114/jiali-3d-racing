import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ARTIFACTS = "/opt/cursor/artifacts";
const BASE = "http://127.0.0.1:4173";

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

async function assertHud(page, label) {
  const ids = ["minimap", "road-name", "speedo", "legal-footer", "reset-track"];
  const boxes = [];
  for (const id of ids) {
    const loc = id === "minimap" ? page.locator("#minimap") : page.getByTestId(id);
    await loc.waitFor({ state: "visible" });
    const box = await loc.boundingBox();
    if (!box) throw new Error(`${label}: missing ${id}`);
    boxes.push([id, box]);
  }
  const touch = page.locator(".touch.show");
  if (await touch.count()) {
    const box = await touch.boundingBox();
    if (box) boxes.push(["touch", box]);
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (rectsIntersect(boxes[i][1], boxes[j][1])) {
        throw new Error(`${label}: ${boxes[i][0]} overlaps ${boxes[j][0]}`);
      }
    }
  }
  const footer = await page.getByTestId("legal-footer").innerText();
  if (!footer.includes("普遍級（0+）") || !footer.includes("OpenStreetMap") || !footer.includes("免責・授權・下架")) {
    throw new Error(`${label}: footer copy missing: ${footer}`);
  }
  const iframes = await page.locator("iframe").count();
  if (iframes !== 0) throw new Error("iframe found");
}

async function assertNotBlank(page, label) {
  const png = await page.screenshot({ type: "png" });
  const stats = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const buckets = new Set();
    let dark = 0;
    for (let i = 0; i < data.length; i += 16) {
      buckets.add(`${data[i] >> 4},${data[i + 1] >> 4},${data[i + 2] >> 4}`);
      if (data[i] + data[i + 1] + data[i + 2] < 80) dark += 1;
    }
    return { buckets: buckets.size, dark, width, height };
  }, png.toString("base64"));
  if (stats.buckets < 12) throw new Error(`${label}: blank/uniform screen (${stats.buckets} buckets)`);
  return stats;
}

async function main() {
  await mkdir(ARTIFACTS, { recursive: true });
  const preview = spawn("npm", ["run", "preview", "-w", "client"], {
    cwd: ROOT,
    stdio: "inherit",
    detached: true,
  });
  try {
    await waitForUrl(`${BASE}/`);
    const browser = await chromium.launch({
      channel: "chrome",
      headless: true,
      args: ["--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"],
    });

    const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    desktop.on("pageerror", (err) => errors.push(err.message));
    await desktop.goto(`${BASE}/?shot=roundabout`, { waitUntil: "load" });
    await desktop.getByTestId("hud").waitFor({ timeout: 20000 });
    await desktop.waitForTimeout(2500);
    await desktop.keyboard.down("w");
    await desktop.waitForTimeout(800);
    await desktop.keyboard.up("w");
    await assertHud(desktop, "sunset");
    console.log("sunset pixels", await assertNotBlank(desktop, "sunset"));
    await desktop.screenshot({ path: `${ARTIFACTS}/v4-desktop-sunset-roundabout.png` });

    await desktop.goto(`${BASE}/?shot=night`, { waitUntil: "load" });
    await desktop.getByTestId("hud").waitFor({ timeout: 20000 });
    await desktop.waitForTimeout(1800);
    await desktop.keyboard.down("w");
    await desktop.keyboard.down(" ");
    await desktop.keyboard.down("Shift");
    await desktop.waitForTimeout(900);
    await assertHud(desktop, "night");
    console.log("night pixels", await assertNotBlank(desktop, "night"));
    await desktop.screenshot({ path: `${ARTIFACTS}/v4-desktop-night-drift-nitro.png` });
    await desktop.keyboard.up("Shift");
    await desktop.keyboard.up(" ");
    await desktop.keyboard.up("w");
    if (errors.length) throw new Error(errors.join("\n"));
    await desktop.close();

    const mobile = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    await mobile.goto(`${BASE}/?shot=mobile`, { waitUntil: "load" });
    await mobile.getByTestId("hud").waitFor({ timeout: 20000 });
    await mobile.waitForTimeout(2000);
    await assertHud(mobile, "portrait");
    console.log("portrait pixels", await assertNotBlank(mobile, "portrait"));
    await mobile.screenshot({ path: `${ARTIFACTS}/v4-mobile-portrait-390x844.png` });
    await mobile.setViewportSize({ width: 844, height: 390 });
    await mobile.waitForTimeout(600);
    await assertHud(mobile, "landscape");
    console.log("landscape pixels", await assertNotBlank(mobile, "landscape"));
    await mobile.screenshot({ path: `${ARTIFACTS}/v4-mobile-landscape-844x390.png` });
    await mobile.close();
    await browser.close();
    console.log("capture ok");
  } finally {
    if (preview.pid) {
      try {
        process.kill(-preview.pid, "SIGTERM");
      } catch {
        preview.kill("SIGTERM");
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
