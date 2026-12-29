import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";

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

async function startSingle(page) {
  await page.getByTestId("start-single").click();
  await page.getByTestId("hud").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForTimeout(4200);
  await page.locator("#hud-speed").waitFor({ state: "visible" });
}

async function main() {
  await mkdir(ARTIFACTS, { recursive: true });
  const server = spawn("npm", ["run", "start", "-w", "server"], {
    cwd: "/workspace",
    stdio: "inherit",
    env: { ...process.env, PORT: "8787" },
  });
  const preview = spawn("npm", ["run", "preview", "-w", "client"], {
    cwd: "/workspace",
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
    await desktop.screenshot({ path: `${ARTIFACTS}/jiali-home-desktop.png`, fullPage: true });
    await startSingle(desktop);
    const canvas = desktop.locator("#map canvas");
    await canvas.waitFor({ state: "visible" });
    await desktop.screenshot({ path: `${ARTIFACTS}/jiali-race-desktop.png` });
    if (desktopErrors.length) throw new Error(`desktop errors:\n${desktopErrors.join("\n")}`);

    const mobileErrors = [];
    const mobile = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    collectErrors(mobile, mobileErrors);
    await mobile.goto(BASE, { waitUntil: "load" });
    await assertHomeLegal(mobile);
    await startSingle(mobile);
    await mobile.screenshot({ path: `${ARTIFACTS}/jiali-race-mobile.png` });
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
