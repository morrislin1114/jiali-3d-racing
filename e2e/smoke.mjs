import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OFFLINE = "http://127.0.0.1:4173/?offline=1";
const ONLINE = "http://127.0.0.1:4173/";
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

async function onlineStyleReachable() {
  try {
    const res = await fetch("https://tiles.openfreemap.org/styles/liberty", {
      method: "GET",
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function collectErrors(page, bucket, { ignoreNlsc = false } = {}) {
  page.on("pageerror", (err) => bucket.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (ignoreNlsc && /nlsc|wmts\.nlsc|Failed to fetch|AJAXError|status of 500|net::ERR/i.test(text)) return;
    bucket.push(`console: ${text}`);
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
    "內政部國土測繪中心",
  ];
  for (const text of required) {
    const loc = page.getByText(text, { exact: false }).first();
    await loc.waitFor({ state: "visible", timeout: 10000 });
  }
}

async function assertOsmInViewport(page) {
  const osm = page.getByTestId("osm-attr");
  const nlsc = page.getByTestId("nlsc-attr");
  await osm.waitFor({ state: "visible" });
  await nlsc.waitFor({ state: "visible" });
  const osmHref = await osm.getAttribute("href");
  const nlscHref = await nlsc.getAttribute("href");
  if (osmHref !== "https://www.openstreetmap.org/copyright") {
    throw new Error(`OSM attribution href is ${osmHref}`);
  }
  if (nlscHref !== "https://maps.nlsc.gov.tw/") {
    throw new Error(`NLSC attribution href is ${nlscHref}`);
  }
  if (osmHref === nlscHref) throw new Error("NLSC and OSM attribution links must be distinct");
  const box = await osm.boundingBox();
  const nlscBox = await nlsc.boundingBox();
  const viewport = page.viewportSize();
  if (!box || !viewport) throw new Error("missing OSM attribution box");
  if (!nlscBox) throw new Error("missing NLSC attribution box");
  if (box.y + box.height > viewport.height + 0.5) {
    throw new Error(`OSM attribution clipped: bottom=${box.y + box.height} viewport=${viewport.height}`);
  }
  if (nlscBox.y + nlscBox.height > viewport.height + 0.5) {
    throw new Error(`NLSC attribution clipped: bottom=${nlscBox.y + nlscBox.height} viewport=${viewport.height}`);
  }
  const pointer = await osm.evaluate((node) => getComputedStyle(node).pointerEvents);
  if (pointer === "none") throw new Error("OSM attribution is not clickable");
  const nlscPointer = await nlsc.evaluate((node) => getComputedStyle(node).pointerEvents);
  if (nlscPointer === "none") throw new Error("NLSC attribution is not clickable");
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
  if (!footerText.includes("內政部國土測繪中心")) {
    throw new Error(`race legal footer missing NLSC attribution: ${footerText}`);
  }
  const whiteSpace = await footer.evaluate((node) => getComputedStyle(node).whiteSpace);
  if (whiteSpace !== "nowrap") throw new Error("race legal footer is not single-line");
  const clipped = await footer.evaluate((node) => node.scrollWidth > node.clientWidth + 1);
  if (clipped) throw new Error("race legal footer text is clipped");
  await page.getByTestId("open-race-legal").click({ trial: true });
}

async function assertLegalModalNlsc(page) {
  await page.getByTestId("open-race-legal").evaluate((node) => node.click());
  const modal = page.locator("#licenses-modal");
  await modal.waitFor({ state: "visible" });
  const text = await modal.innerText();
  for (const needle of ["內政部國土測繪中心", "PHOTO2", "非內政部國土測繪中心官方出品", "不經本作品伺服器代理"]) {
    if (!text.includes(needle)) throw new Error(`legal modal missing: ${needle}`);
  }
  await modal.getByRole("button", { name: "關閉" }).evaluate((node) => node.click());
  await modal.waitFor({ state: "hidden" });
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
    const hittable = await btn.evaluate((node) => {
      const r = node.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!hit && (hit === node || node.contains(hit));
    });
    if (!hittable) throw new Error(`${label} is not clickable`);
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
  await page.getByTestId("cam-overhead").evaluate((node) => node.click());
  if ((await hud.getAttribute("data-camera-preset")) !== "overhead") {
    throw new Error("overhead preset did not apply");
  }
  await page.getByTestId("cam-chase").evaluate((node) => node.click());
  if ((await hud.getAttribute("data-camera-preset")) !== "chase") {
    throw new Error("chase preset did not apply");
  }
  await page.getByTestId("cam-street").evaluate((node) => node.click());
  if ((await hud.getAttribute("data-camera-preset")) !== "street") {
    throw new Error("street preset did not apply");
  }
  const before = Number(await hud.getAttribute("data-zoom"));
  await page.getByTestId("zoom-in").evaluate((node) => node.click());
  const afterIn = Number(await hud.getAttribute("data-zoom"));
  if (!(afterIn > before - 0.001)) throw new Error(`zoom-in failed: ${before} -> ${afterIn}`);
  await page.getByTestId("zoom-out").evaluate((node) => node.click());
  await page.getByTestId("zoom-out").evaluate((node) => node.click());
  const afterOut = Number(await hud.getAttribute("data-zoom"));
  if (!(afterOut < afterIn)) throw new Error(`zoom-out failed: ${afterIn} -> ${afterOut}`);
  if (afterOut < 16 || afterIn > 19.8) throw new Error(`zoom escaped clamp: ${afterOut}..${afterIn}`);
  await page.getByTestId("cam-street").evaluate((node) => node.click());
}

function rectsIntersect(a, b) {
  return !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
}

async function assertSettingsClearOfZoom(page) {
  const pop = page.getByTestId("settings-pop");
  await pop.waitFor({ state: "visible" });
  const popBox = await pop.boundingBox();
  const zoomIn = await page.getByTestId("zoom-in").boundingBox();
  const zoomOut = await page.getByTestId("zoom-out").boundingBox();
  if (!popBox || !zoomIn || !zoomOut) throw new Error("missing settings or zoom bounding boxes");
  if (rectsIntersect(popBox, zoomIn)) {
    throw new Error(`settings-pop overlaps zoom-in: pop=${JSON.stringify(popBox)} zoomIn=${JSON.stringify(zoomIn)}`);
  }
  if (rectsIntersect(popBox, zoomOut)) {
    throw new Error(`settings-pop overlaps zoom-out: pop=${JSON.stringify(popBox)} zoomOut=${JSON.stringify(zoomOut)}`);
  }

  const settingIds = ["light-cycle", "auto-accel", "auto-align", "basemap-toggle"];
  const steerMode = page.getByTestId("steer-mode");
  if (await steerMode.count()) settingIds.push("steer-mode");

  for (const id of settingIds) {
    const btn = page.getByTestId(id);
    await btn.waitFor({ state: "visible" });
    const box = await btn.boundingBox();
    if (!box) throw new Error(`missing box for ${id}`);
    const probes = [
      { name: "center", x: box.x + box.width / 2, y: box.y + box.height / 2 },
      { name: "right", x: box.x + box.width - 4, y: box.y + box.height / 2 },
    ];
    for (const probe of probes) {
      const hit = await page.evaluate(({ x, y }) => {
        const el = document.elementFromPoint(x, y);
        const button = el?.closest("button");
        return {
          testid: button?.getAttribute("data-testid") ?? el?.getAttribute("data-testid") ?? null,
          tag: button?.tagName ?? el?.tagName ?? null,
        };
      }, probe);
      if (hit.testid !== id) {
        throw new Error(
          `${id} ${probe.name} hit ${hit.testid ?? hit.tag ?? "nothing"} at (${probe.x.toFixed(1)}, ${probe.y.toFixed(1)})`,
        );
      }
    }
  }
}

async function assertSettingsPopover(page) {
  const toggle = page.getByTestId("settings-toggle");
  const pop = page.getByTestId("settings-pop");
  await toggle.waitFor({ state: "visible" });
  if (await pop.isVisible()) throw new Error("settings popover should start collapsed");
  await toggle.evaluate((node) => node.click());
  await pop.waitFor({ state: "visible" });
  await page.getByTestId("light-cycle").waitFor({ state: "visible" });
  await page.getByTestId("auto-accel").waitFor({ state: "visible" });
  await page.getByTestId("auto-align").waitFor({ state: "visible" });
  await page.getByTestId("basemap-toggle").waitFor({ state: "visible" });
  await assertSettingsClearOfZoom(page);
  await toggle.evaluate((node) => node.click());
  await pop.waitFor({ state: "hidden" });
  await toggle.evaluate((node) => node.click());
  await pop.waitFor({ state: "visible" });
  await assertSettingsClearOfZoom(page);
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("missing viewport for outside click");
  await page.mouse.click(Math.round(viewport.width / 2), Math.round(viewport.height / 2));
  await pop.waitFor({ state: "hidden" });
}

async function decodeScreenshotPixels(page, png) {
  const b64 = png.toString("base64");
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2d context missing");
    ctx.drawImage(img, 0, 0);
    const { data: pixels, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return { pixels: Array.from(pixels), width, height };
  }, b64);
}

function classifyRacePixels(pixels, width, height) {
  const x0 = Math.floor(width * 0.18);
  const x1 = Math.floor(width * 0.82);
  const y0 = Math.floor(height * 0.28);
  const y1 = Math.floor(height * 0.78);
  let samples = 0;
  let paleBlue = 0;
  let asphalt = 0;
  let yellow = 0;
  let green = 0;
  let car = 0;
  let curb = 0;
  let glow = 0;
  const buckets = new Set();
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const i = (y * width + x) * 4;
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      samples += 1;
      buckets.add(`${r >> 4},${g >> 4},${b >> 4}`);
      const pale = b > 168 && g > 150 && r > 128 && b + 8 >= r && Math.abs(g - b) < 55;
      if (pale) paleBlue += 1;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (max < 110 && min > 12 && max - min < 36 && r < 100 && g < 105 && b < 112) asphalt += 1;
      if (r > 165 && g > 125 && b < 120 && r > b + 45 && g > b + 20) yellow += 1;
      if (g > 68 && g > r + 10 && g > b + 6 && r < 170 && b < 160) green += 1;
      const teal = g > 70 && b > 70 && r < 110 && g > r + 24 && Math.abs(g - b) < 60;
      const cream = r > 190 && g > 180 && b > 150 && Math.abs(r - g) < 40;
      if (teal || cream) car += 1;
      const redCurb = r > 170 && g < 90 && b < 90 && r > g + 70;
      const whiteCurb = r > 210 && g > 200 && b > 190 && Math.abs(r - g) < 28;
      if (redCurb || whiteCurb) curb += 1;
      const cyan = b > 150 && g > 140 && r < 120 && b > r + 40;
      const amber = r > 190 && g > 130 && b < 90 && r > b + 80;
      const sharp = r > 190 && g < 90 && b < 70;
      if (cyan || amber || sharp) glow += 1;
    }
  }
  return {
    samples,
    paleBlueRatio: paleBlue / samples,
    asphalt,
    yellow,
    green,
    car,
    curb,
    glow,
    uniqueBuckets: buckets.size,
  };
}

async function assertRaceViewportColors(page, label) {
  const png = await page.screenshot({ type: "png" });
  const decoded = await decodeScreenshotPixels(page, png);
  const stats = classifyRacePixels(decoded.pixels, decoded.width, decoded.height);
  if (stats.paleBlueRatio > 0.78) {
    throw new Error(`${label}: viewport is a pale-blue silhouette (${(stats.paleBlueRatio * 100).toFixed(1)}% pale blue)`);
  }
  if (stats.uniqueBuckets < 18) {
    throw new Error(`${label}: viewport colors too uniform (${stats.uniqueBuckets} buckets)`);
  }
  if (stats.asphalt < 40) throw new Error(`${label}: missing dark-gray asphalt pixels (${stats.asphalt})`);
  if (stats.yellow < 8) throw new Error(`${label}: missing yellow lane-line pixels (${stats.yellow})`);
  if (stats.green < 12) throw new Error(`${label}: missing green tree pixels (${stats.green})`);
  if (stats.car < 8) throw new Error(`${label}: missing player-car color pixels (${stats.car})`);
  if (stats.curb < 6) throw new Error(`${label}: missing curb/boundary pixels (${stats.curb})`);
  if (stats.glow < 6) throw new Error(`${label}: missing glowing centerline/boundary pixels (${stats.glow})`);
  return stats;
}

function axisGap(a, b) {
  const overlapX = !(a.x + a.width <= b.x || b.x + b.width <= a.x);
  const overlapY = !(a.y + a.height <= b.y || b.y + b.height <= a.y);
  const gapX = a.x + a.width <= b.x ? b.x - (a.x + a.width) : b.x + b.width <= a.x ? a.x - (b.x + b.width) : 0;
  const gapY = a.y + a.height <= b.y ? b.y - (a.y + a.height) : b.y + b.height <= a.y ? a.y - (b.y + b.height) : 0;
  if (overlapX && overlapY) return -1;
  if (overlapX) return gapY;
  if (overlapY) return gapX;
  return Math.hypot(gapX, gapY);
}

async function assertLandscapeSettingsClear(page) {
  const pop = await page.getByTestId("settings-pop").boundingBox();
  if (!pop) throw new Error("missing expanded settings-pop box in landscape");
  const camBar = page.locator(".cam-bar");
  const targets = [
    ["minimap", await page.locator("#minimap").boundingBox()],
    ["steer-bar", await page.getByTestId("steer-bar").boundingBox()],
    ["touch", await page.locator(".touch.show").boundingBox()],
    ["hud-top", await page.getByTestId("hud-top").boundingBox()],
    ["cam-bar", await camBar.boundingBox()],
    ["reset-track", await page.getByTestId("reset-track").boundingBox()],
    ["zoom-in", await page.getByTestId("zoom-in").boundingBox()],
    ["zoom-out", await page.getByTestId("zoom-out").boundingBox()],
  ];
  const rally = page.getByTestId("rally-callout");
  if (await rally.isVisible()) targets.push(["rally-callout", await rally.boundingBox()]);
  const measured = { pop, gaps: {} };
  for (const [name, box] of targets) {
    if (!box) throw new Error(`missing ${name} box for landscape settings overlap check`);
    if (rectsIntersect(pop, box)) {
      throw new Error(`landscape settings-pop overlaps ${name}: pop=${JSON.stringify(pop)} ${name}=${JSON.stringify(box)}`);
    }
    const gap = axisGap(pop, box);
    measured.gaps[name] = Number(gap.toFixed(1));
    if (gap < 8) {
      throw new Error(`landscape settings-pop clearance to ${name} is ${gap.toFixed(1)}px (< 8px)`);
    }
  }
  console.log(`landscape settings clearance ${JSON.stringify(measured)}`);
}

async function assertHudZeroOverlap(page, label) {
  const ids = [
    ["hud-top", await page.getByTestId("hud-top").boundingBox()],
    ["camera-presets", await page.getByTestId("camera-presets").boundingBox()],
    ["zoom-in", await page.getByTestId("zoom-in").boundingBox()],
    ["zoom-out", await page.getByTestId("zoom-out").boundingBox()],
    ["minimap", await page.locator("#minimap").boundingBox()],
    ["legal-footer", await page.getByTestId("legal-footer").boundingBox()],
    ["reset-track", await page.getByTestId("reset-track").boundingBox()],
  ];
  const rally = page.getByTestId("rally-callout");
  if (await rally.isVisible()) ids.push(["rally-callout", await rally.boundingBox()]);
  const settings = page.getByTestId("settings-pop");
  if (await settings.isVisible()) ids.push(["settings-pop", await settings.boundingBox()]);
  const steer = page.getByTestId("steer-bar");
  if ((await steer.count()) && (await steer.isVisible())) ids.push(["steer-bar", await steer.boundingBox()]);
  const touch = page.locator(".touch.show");
  if (await touch.count()) ids.push(["touch", await touch.boundingBox()]);

  const boxes = ids.filter(([, box]) => box);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const [aName, a] = boxes[i];
      const [bName, b] = boxes[j];
      if (aName.startsWith("zoom") && bName.startsWith("zoom")) continue;
      if ((aName === "hud-top" && bName === "camera-presets") || (bName === "hud-top" && aName === "camera-presets")) {
        continue;
      }
      if (rectsIntersect(a, b)) {
        throw new Error(`${label}: ${aName} overlaps ${bName}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
      }
    }
  }
}

async function driveUntilRally(page) {
  await page.keyboard.down("ArrowUp");
  for (let i = 0; i < 50; i++) {
    const rally = page.getByTestId("rally-callout");
    if (await rally.isVisible()) {
      await page.keyboard.up("ArrowUp");
      return true;
    }
    await page.waitForTimeout(400);
  }
  await page.keyboard.up("ArrowUp");
  return page.getByTestId("rally-callout").isVisible();
}

async function assertBasemapToggle(page) {
  const hud = page.getByTestId("hud");
  await page.getByTestId("settings-toggle").evaluate((node) => node.click());
  await page.getByTestId("settings-pop").waitFor({ state: "visible" });
  const btn = page.getByTestId("basemap-toggle");
  const before = (await btn.innerText()).trim();
  if (!before.includes("底圖：")) throw new Error(`unexpected basemap label: ${before}`);
  await btn.evaluate((node) => node.click());
  const after = (await btn.innerText()).trim();
  if (after === before && (await hud.getAttribute("data-basemap")) !== "offline") {
    throw new Error(`basemap toggle did not change: ${before}`);
  }
  await page.getByTestId("settings-toggle").evaluate((node) => node.click());
  await page.getByTestId("settings-pop").waitFor({ state: "hidden" });
}

async function assertNotBlankScreen(page, label) {
  const png = await page.screenshot({ type: "png" });
  const decoded = await decodeScreenshotPixels(page, png);
  const stats = classifyRacePixels(decoded.pixels, decoded.width, decoded.height);
  if (stats.paleBlueRatio > 0.92) throw new Error(`${label}: blank pale screen`);
  if (stats.uniqueBuckets < 10) throw new Error(`${label}: blank/white screen (${stats.uniqueBuckets} buckets)`);
  return stats;
}

async function assertMobileModalClear(page) {
  await page.getByTestId("open-race-legal").evaluate((node) => node.click());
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
  await close.evaluate((node) => node.click());
  await modal.waitFor({ state: "hidden" });
}

async function clickTestId(page, testId) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const clicked = await page.evaluate((id) => {
      const node = document.querySelector(`[data-testid="${id}"]`);
      if (!(node instanceof HTMLElement)) return false;
      node.click();
      return true;
    }, testId);
    if (clicked) return;
    await page.waitForTimeout(200);
  }
  throw new Error(`missing click target ${testId}`);
}

async function startSingle(page) {
  await clickTestId(page, "start-single");
  const hudDeadline = Date.now() + 40000;
  let hudReady = false;
  while (Date.now() < hudDeadline) {
    hudReady = await page.evaluate(() => !!document.querySelector("[data-testid='hud']"));
    if (hudReady) break;
    await page.waitForTimeout(250);
  }
  if (!hudReady) throw new Error("race hud did not appear");
  await page.waitForTimeout(4200);
  await page.locator("#hud-speed").waitFor({ state: "visible" });
}

async function runOnlineProbe(browser) {
  const reachable = await onlineStyleReachable();
  if (!reachable) {
    console.log("online style unreachable; skipping online pixel probe");
    return;
  }
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  collectErrors(page, errors);
  await page.goto(ONLINE, { waitUntil: "load" });
  await page.getByTestId("home").waitFor();
    await startSingle(page);
    await page.locator("#map canvas").first().waitFor({ state: "visible" });
    await page.waitForTimeout(1800);
    const onlineBasemap = await page.getByTestId("hud").getAttribute("data-basemap");
    if (onlineBasemap !== "nlsc") {
      throw new Error(`expected default NLSC aerial basemap, got ${onlineBasemap}`);
    }
    await driveUntilRally(page);
    await assertRaceViewportColors(page, "online");
    await assertCamBarBelowHud(page);
    await assertOsmInViewport(page);
    await assertHudZeroOverlap(page, "online-desktop");
    await page.screenshot({ path: `${ARTIFACTS}/jiali-v3-desktop.png` });
    await page.screenshot({ path: `${ARTIFACTS}/jiali-v3-desktop-v2.png` });
    if (errors.length) throw new Error(`online errors:\n${errors.join("\n")}`);
    await page.close();
    console.log("online style pixel probe ok");
}

async function runNlscFallbackProbe(browser) {
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  collectErrors(page, errors, { ignoreNlsc: true });
  await page.route("**://wmts.nlsc.gov.tw/**", (route) => route.fulfill({ status: 500, body: "nlsc-fail" }));
  await page.goto(ONLINE, { waitUntil: "load" });
  await page.getByTestId("home").waitFor();
  await startSingle(page);
  await page.waitForTimeout(4600);
  const hud = page.getByTestId("hud");
  const basemap = await hud.getAttribute("data-basemap");
  if (basemap === "nlsc") {
    throw new Error("NLSC failure did not fall back from aerial basemap");
  }
  await assertNotBlankScreen(page, "nlsc-fallback");
  await assertOsmInViewport(page);
  if (errors.length) throw new Error(`nlsc fallback errors:\n${errors.join("\n")}`);
  await page.close();
  console.log("nlsc fallback probe ok");
}

async function runBasemapToggleProbe(browser) {
  const reachable = await onlineStyleReachable();
  if (!reachable) {
    console.log("online style unreachable; skipping basemap toggle probe");
    return;
  }
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  collectErrors(page, errors, { ignoreNlsc: true });
  await page.goto(ONLINE, { waitUntil: "load" });
  await page.getByTestId("home").waitFor();
  await startSingle(page);
  await page.waitForTimeout(1600);
  await driveUntilRally(page);
  await assertHudZeroOverlap(page, "online-mobile");
  await page.screenshot({ path: `${ARTIFACTS}/jiali-v3-mobile.png` });
  await page.screenshot({ path: `${ARTIFACTS}/jiali-v3-mobile-v2.png` });
  await page.getByTestId("settings-toggle").evaluate((node) => node.click());
  await page.getByTestId("settings-pop").waitFor({ state: "visible" });
  const aerialLabel = (await page.getByTestId("basemap-toggle").innerText()).trim();
  const mobileBasemap = await page.getByTestId("hud").getAttribute("data-basemap");
  if (mobileBasemap === "nlsc" && !aerialLabel.includes("航照實景")) {
    throw new Error(`expected 底圖：航照實景, got ${aerialLabel}`);
  }
  if (!aerialLabel.includes("底圖：")) {
    throw new Error(`missing basemap toggle label: ${aerialLabel}`);
  }
  await assertSettingsClearOfZoom(page);
  await assertHudZeroOverlap(page, "online-mobile-settings");
  await page.screenshot({ path: `${ARTIFACTS}/jiali-v3-mobile-settings.png` });
  await page.screenshot({ path: `${ARTIFACTS}/jiali-v3-mobile-settings-v2.png` });
  await page.getByTestId("settings-toggle").evaluate((node) => node.click());
  await assertBasemapToggle(page);
  await assertHudZeroOverlap(page, "online-mobile-toggle");
  if (errors.length) throw new Error(`basemap toggle errors:\n${errors.join("\n")}`);
  await page.close();
  console.log("basemap toggle probe ok");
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
    await waitForUrl("http://127.0.0.1:4173/");
    await waitForUrl("http://127.0.0.1:8787/health");
    let browser = await chromium.launch({
      channel: "chrome",
      headless: true,
      args: ["--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"],
    });

    await runOnlineProbe(browser);
    await runNlscFallbackProbe(browser);
    await runBasemapToggleProbe(browser);
    await browser.close();
    browser = await chromium.launch({
      channel: "chrome",
      headless: true,
      args: ["--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"],
    });

    const desktopErrors = [];
    const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    collectErrors(desktop, desktopErrors);
    await desktop.goto(OFFLINE, { waitUntil: "load" });
    await desktop.getByTestId("home").waitFor();
    await assertHomeLegal(desktop);
    await assertStreetViewLink(desktop);
    await desktop.screenshot({ path: `${ARTIFACTS}/jiali-v2-home-desktop.png` });
    await startSingle(desktop);
    await desktop.locator("#map canvas").first().waitFor({ state: "visible" });
    await assertCameraAndZoom(desktop);
    await assertCamBarBelowHud(desktop);
    await assertSettingsPopover(desktop);
    await assertOsmInViewport(desktop);
    await assertLegalModalNlsc(desktop);
    await desktop.keyboard.down("ArrowUp");
    await desktop.waitForTimeout(1800);
    await desktop.keyboard.up("ArrowUp");
    await driveUntilRally(desktop);
    await assertRaceViewportColors(desktop, "offline-desktop");
    await assertHudZeroOverlap(desktop, "offline-desktop");
    await desktop.screenshot({ path: `${ARTIFACTS}/jiali-v2-hotfix-desktop.png` });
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
    await mobile.goto(OFFLINE, { waitUntil: "load" });
    await mobile.getByTestId("home").waitFor();
    await assertHomeLegal(mobile);
    await assertLobbyButtonsClear(mobile);
    await assertStreetViewLink(mobile);
    await mobile.screenshot({ path: `${ARTIFACTS}/jiali-home-mobile-r2.png` });
    await startSingle(mobile);
    await assertCameraAndZoom(mobile);
    await assertCamBarBelowHud(mobile);
    await assertSettingsPopover(mobile);
    await assertOsmInViewport(mobile);
    await assertLegalModalNlsc(mobile);
    await assertMobileModalClear(mobile);
    await driveUntilRally(mobile);
    await mobile.waitForTimeout(800);
    await assertRaceViewportColors(mobile, "offline-mobile");
    await assertHudZeroOverlap(mobile, "offline-mobile");
    await mobile.screenshot({ path: `${ARTIFACTS}/jiali-v2-hotfix-mobile.png` });
    await mobile.getByTestId("settings-toggle").evaluate((node) => node.click());
    await mobile.getByTestId("settings-pop").waitFor({ state: "visible" });
    await assertSettingsClearOfZoom(mobile);
    await assertHudZeroOverlap(mobile, "offline-mobile-settings");
    await mobile.screenshot({ path: `${ARTIFACTS}/jiali-v2-hotfix-mobile-settings.png` });
    await mobile.getByTestId("settings-toggle").evaluate((node) => node.click());
    await mobile.setViewportSize({ width: 844, height: 390 });
    await mobile.waitForTimeout(400);
    await assertHudZeroOverlap(mobile, "offline-mobile-landscape");
    await assertOsmInViewport(mobile);
    await mobile.getByTestId("settings-toggle").evaluate((node) => node.click());
    await mobile.getByTestId("settings-pop").waitFor({ state: "visible" });
    await assertLandscapeSettingsClear(mobile);
    await assertHudZeroOverlap(mobile, "offline-mobile-landscape-settings");
    await mobile.getByTestId("settings-toggle").evaluate((node) => node.click());
    await mobile.getByTestId("settings-pop").waitFor({ state: "hidden" });
    await mobile.screenshot({ path: `${ARTIFACTS}/jiali-v2-hotfix-mobile-settings-r1.png` });
    await mobile.getByTestId("settings-toggle").evaluate((node) => node.click());
    await mobile.screenshot({ path: `${ARTIFACTS}/jiali-v2-streetview-mobile-r2.png` });
    await mobile.screenshot({ path: `${ARTIFACTS}/jiali-v2-streetview-mobile.png` });
    await mobile.screenshot({ path: `${ARTIFACTS}/jiali-race-mobile-r2.png` });
    if (mobileErrors.length) throw new Error(`mobile errors:\n${mobileErrors.join("\n")}`);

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
