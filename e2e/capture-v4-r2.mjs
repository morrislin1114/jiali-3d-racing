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
    await desktop.goto(`${BASE}/?shot=roundabout`, { waitUntil: "load" });
    await desktop.getByTestId("hud").waitFor({ timeout: 20000 });
    await desktop.waitForTimeout(2200);
    await desktop.screenshot({ path: `${ARTIFACTS}/v4-r2-desktop-sunset-roundabout.png` });

    await desktop.goto(`${BASE}/?shot=night`, { waitUntil: "load" });
    await desktop.getByTestId("hud").waitFor({ timeout: 20000 });
    await desktop.waitForTimeout(1600);
    await desktop.screenshot({ path: `${ARTIFACTS}/v4-r2-desktop-night-traffic.png` });

    await desktop.keyboard.down("w");
    await desktop.keyboard.down(" ");
    await desktop.keyboard.down("Shift");
    await desktop.waitForTimeout(1100);
    await desktop.screenshot({ path: `${ARTIFACTS}/v4-r2-desktop-drift-nitro.png` });
    await desktop.close();

    const mobile = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    await mobile.goto(`${BASE}/?shot=mobile`, { waitUntil: "load" });
    await mobile.getByTestId("hud").waitFor({ timeout: 20000 });
    await mobile.waitForTimeout(1800);
    await mobile.screenshot({ path: `${ARTIFACTS}/v4-r2-mobile-portrait-390x844.png` });
    await mobile.setViewportSize({ width: 844, height: 390 });
    await mobile.waitForTimeout(500);
    await mobile.getByTestId("settings-toggle").click();
    await mobile.getByTestId("settings-pop").waitFor({ state: "visible" });
    await mobile.screenshot({ path: `${ARTIFACTS}/v4-r2-mobile-landscape-844x390-settings.png` });
    await mobile.close();
    await browser.close();
    console.log("capture r2 ok");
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
