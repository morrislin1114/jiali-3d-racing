import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = "http://127.0.0.1:4173/?offline=1";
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

function collectErrors(page, bucket) {
  page.on("pageerror", (err) => bucket.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") bucket.push(`console: ${msg.text()}`);
  });
}

async function assertHomeLegal(page) {
  const required = [
    "本遊戲為虛擬娛樂作品，賽道與地標係藝術化呈現，現實中請遵守道路交通安全規則，切勿模仿危險駕駛。",
    "本作品與臺南市政府、佳里金唐殿、蕭壠文化園區及任何公私機構無合作、贊助或背書關係。",
    "ODbL 1.0",
    "BSD-3-Clause",
    "MIT",
    "https://github.com/morrislin1114/jiali-3d-racing/issues",
    "普遍級（0+）",
    "© OpenStreetMap contributors",
  ];
  for (const text of required) {
    const loc = page.getByText(text, { exact: false }).first();
    await loc.waitFor({ state: "visible", timeout: 10000 });
  }
}

async function assertOsmInViewport(page) {
  const osm = page.getByTestId("osm-attr");
  await osm.waitFor({ state: "visible" });
  const box = await osm.boundingBox();
  const viewport = page.viewportSize();
  if (!box || !viewport) throw new Error("missing OSM attribution box");
  if (box.y + box.height > viewport.height + 0.5) {
    throw new Error(`OSM attribution clipped: bottom=${box.y + box.height} viewport=${viewport.height}`);
  }
  const pointer = await osm.evaluate((node) => getComputedStyle(node).pointerEvents);
  if (pointer === "none") throw new Error("OSM attribution is not clickable");
  const footer = page.getByTestId("legal-footer");
  const footerBox = await footer.boundingBox();
  if (!footerBox || !viewport) throw new Error("missing legal footer box");
  if (footerBox.y + footerBox.height > viewport.height + 0.5) {
    throw new Error(`legal footer clipped: bottom=${footerBox.y + footerBox.height} viewport=${viewport.height}`);
  }
  const footerPointer = await footer.evaluate((node) => getComputedStyle(node).pointerEvents);
  if (footerPointer === "none") throw new Error("race legal footer is not clickable");
  const footerText = (await footer.innerText()).replace(/\s+/g, "");
  if (!footerText.includes("普遍級（0+）") || !footerText.includes("免責・授權・下架")) {
    throw new Error(`race legal footer missing required copy: ${footerText}`);
  }
  const whiteSpace = await footer.evaluate((node) => getComputedStyle(node).whiteSpace);
  if (whiteSpace !== "nowrap") throw new Error("race legal footer is not single-line");
  await page.getByTestId("open-race-legal").click({ trial: true });
}

async function assertLobbyButtonsClear(page) {
  const labels = ["單人計時賽 + 幽靈車", "建立多人房間", "加入房間", "關於 / 授權"];
  const footer = page.getByTestId("legal-footer");
  const footerBox = await footer.boundingBox();
  for (const label of labels) {
    const btn = page.getByRole("button", { name: label });
    await btn.waitFor({ state: "visible" });
    const box = await btn.boundingBox();
    if (!box || !footerBox) throw new Error(`missing box for ${label}`);
    const overlap = !(box.y + box.height <= footerBox.y || footerBox.y + footerBox.height <= box.y);
    if (overlap) throw new Error(`footer overlaps ${label}`);
    await btn.click({ trial: true });
  }
}

async function assertStreetViewLink(page) {
  const link = page.getByTestId("streetview-link").first();
  await link.waitFor({ state: "visible" });
  const target = await link.getAttribute("target");
  const rel = (await link.getAttribute("rel")) ?? "";
  if (target !== "_blank") throw new Error(`streetview target is ${target}`);
  if (!rel.includes("noopener") || !rel.includes("noreferrer")) {
    throw new Error(`streetview rel missing noopener/noreferrer: ${rel}`);
  }
  const href = await link.getAttribute("href");
  if (!href || !href.startsWith("https://www.google.com/maps")) {
    throw new Error(`unexpected streetview href: ${href}`);
  }
  const iframes = await page.locator("iframe").count();
  if (iframes !== 0) throw new Error(`expected zero iframes, found ${iframes}`);
}

async function assertCamBarBelowHud(page) {
  const hudTop = await page.getByTestId("hud-top").boundingBox();
  const camBar = await page.getByTestId("camera-presets").boundingBox();
  if (!hudTop || !camBar) throw new Error("missing hud-top or cam-bar box");
  const hudBottom = hudTop.y + hudTop.height;
  if (camBar.y < hudBottom) {
    throw new Error(`cam-bar overlaps hud-top: camBar.top=${camBar.y} hudTop.bottom=${hudBottom}`);
  }
}

async function assertCameraAndZoom(page) {
  const hud = page.getByTestId("hud");
  await hud.waitFor({ state: "visible" });
  const preset = await hud.getAttribute("data-camera-preset");
  if (preset !== "street") throw new Error(`default camera preset is ${preset}`);
  await page.getByTestId("cam-overhead").click();
  if ((await hud.getAttribute("data-camera-preset")) !== "overhead") {
    throw new Error("overhead preset did not apply");
  }
  await page.getByTestId("cam-chase").click();
  if ((await hud.getAttribute("data-camera-preset")) !== "chase") {
    throw new Error("chase preset did not apply");
  }
  await page.getByTestId("cam-street").click();
  if ((await hud.getAttribute("data-camera-preset")) !== "street") {
    throw new Error("street preset did not apply");
  }
  const before = Number(await hud.getAttribute("data-zoom"));
  await page.getByTestId("zoom-in").click();
  const afterIn = Number(await hud.getAttribute("data-zoom"));
  if (!(afterIn > before - 0.001)) throw new Error(`zoom-in failed: ${before} -> ${afterIn}`);
  await page.getByTestId("zoom-out").click();
  await page.getByTestId("zoom-out").click();
  const afterOut = Number(await hud.getAttribute("data-zoom"));
  if (!(afterOut < afterIn)) throw new Error(`zoom-out failed: ${afterIn} -> ${afterOut}`);
  if (afterOut < 16 || afterIn > 19.8) throw new Error(`zoom escaped clamp: ${afterOut}..${afterIn}`);
  await page.getByTestId("cam-street").click();
}

async function assertMobileModalClear(page) {
  await page.getByTestId("open-race-legal").click();
  const modal = page.locator("#licenses-modal");
  await modal.waitFor({ state: "visible" });
  const close = modal.getByRole("button", { name: "關閉" });
  await close.click({ trial: true });
  const covered = await page.evaluate(() => {
    const modalEl = document.getElementById("licenses-modal");
    const closeBtn = modalEl?.querySelector("button.primary");
    if (!modalEl || !closeBtn) return "missing modal";
    const r = closeBtn.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!top || !modalEl.contains(top)) return `close covered by ${top?.className ?? "unknown"}`;
    const touchBtn = document.querySelector(".touch button");
    if (touchBtn) {
      const tb = touchBtn.getBoundingClientRect();
      const hit = document.elementFromPoint(tb.left + tb.width / 2, tb.top + tb.height / 2);
      if (hit && touchBtn.contains(hit)) return "touch button still hittable above modal";
    }
    const zModal = Number(getComputedStyle(modalEl).zIndex);
    const touch = document.querySelector(".touch");
    const zTouch = touch ? Number(getComputedStyle(touch).zIndex) || 0 : 0;
    if (zModal <= zTouch) return `modal z-index ${zModal} <= touch ${zTouch}`;
    return "";
  });
  if (covered) throw new Error(`mobile modal overlap: ${covered}`);
  await close.click();
  await modal.waitFor({ state: "hidden" });
}

async function startSingle(page) {
  await page.getByTestId("start-single").click();
  await page.getByTestId("hud").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForTimeout(4200);
  await page.locator("#hud-speed").waitFor({ state: "visible" });
}

async function main() {
  await mkdir(ARTIFACTS, { recursive: true });
  const server = spawn("npm", ["run", "start", "-w", "server"], {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env, PORT: "8787" },
  });
  const preview = spawn("npm", ["run", "preview", "-w", "client"], {
    cwd: ROOT,
    stdio: "inherit",
  });
  try {
    await waitForUrl("http://127.0.0.1:4173/");
    await waitForUrl("http://127.0.0.1:8787/health");
    const browser = await chromium.launch({
      channel: "chrome",
      headless: true,
      args: ["--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"],
    });

    const desktopErrors = [];
    const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    collectErrors(desktop, desktopErrors);
    await desktop.goto(BASE, { waitUntil: "load" });
    await desktop.getByTestId("home").waitFor();
    await assertHomeLegal(desktop);
    await assertStreetViewLink(desktop);
    await desktop.screenshot({ path: `${ARTIFACTS}/jiali-v2-home-desktop.png` });
    await startSingle(desktop);
    await desktop.locator("#map canvas").first().waitFor({ state: "visible" });
    await assertCameraAndZoom(desktop);
    await assertCamBarBelowHud(desktop);
    await assertOsmInViewport(desktop);
    await desktop.keyboard.down("ArrowUp");
    await desktop.waitForTimeout(1800);
    await desktop.keyboard.up("ArrowUp");
    await desktop.screenshot({ path: `${ARTIFACTS}/jiali-v2-streetview-desktop-r2.png` });
    await desktop.screenshot({ path: `${ARTIFACTS}/jiali-v2-streetview-desktop.png` });
    await desktop.screenshot({ path: `${ARTIFACTS}/jiali-race-desktop-r2.png` });
    if (desktopErrors.length) throw new Error(`desktop errors:\n${desktopErrors.join("\n")}`);

    const mobileErrors = [];
    const mobile = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    collectErrors(mobile, mobileErrors);
    await mobile.goto(BASE, { waitUntil: "load" });
    await mobile.getByTestId("home").waitFor();
    await assertHomeLegal(mobile);
    await assertLobbyButtonsClear(mobile);
    await assertStreetViewLink(mobile);
    await mobile.screenshot({ path: `${ARTIFACTS}/jiali-home-mobile-r2.png` });
    await startSingle(mobile);
    await assertCameraAndZoom(mobile);
    await assertCamBarBelowHud(mobile);
    await assertOsmInViewport(mobile);
    await assertMobileModalClear(mobile);
    await mobile.waitForTimeout(800);
    await mobile.screenshot({ path: `${ARTIFACTS}/jiali-v2-streetview-mobile-r2.png` });
    await mobile.screenshot({ path: `${ARTIFACTS}/jiali-v2-streetview-mobile.png` });
    await mobile.screenshot({ path: `${ARTIFACTS}/jiali-race-mobile-r2.png` });
    if (mobileErrors.length) throw new Error(`mobile errors:\n${mobileErrors.join("\n")}`);

    await browser.close();
    console.log("smoke ok");
  } finally {
    preview.kill("SIGTERM");
    server.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
