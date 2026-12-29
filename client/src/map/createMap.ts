import { Map as MapLibreMap, setWorkerUrl, type StyleSpecification } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { createFallbackStyle } from "./fallbackStyle";
import { TRACK } from "../game/trackData";
import { CAMERA_PRESETS, DEFAULT_CAMERA_PRESET } from "../game/camera";
import { LIGHTS, type LightPreset } from "./lighting";

setWorkerUrl(workerUrl);

const ONLINE_STYLE = "https://tiles.openfreemap.org/styles/liberty";
const LOAD_TIMEOUT_MS = 4500;

export type MapHandle = {
  map: MapLibreMap;
  usedFallback: boolean;
};

function hideCommercialPois(map: MapLibreMap) {
  const style = map.getStyle();
  for (const layer of style.layers ?? []) {
    if (layer.id.startsWith("poi") || layer.id.includes("shield") || layer.id === "road_one_way_arrow") {
      try {
        map.setLayoutProperty(layer.id, "visibility", "none");
      } catch {
        /* ignore missing */
      }
    }
  }
}

function ensure3dBuildings(map: MapLibreMap) {
  if (map.getLayer("building-3d")) {
    map.setLayoutProperty("building-3d", "visibility", "visible");
  }
}

export async function createRaceMap(container: HTMLElement, forceOffline: boolean): Promise<MapHandle> {
  const start = { lng: TRACK.start.lng, lat: TRACK.start.lat };
  const preset = CAMERA_PRESETS[DEFAULT_CAMERA_PRESET];
  let usedFallback = forceOffline;
  const style: string | StyleSpecification = forceOffline ? createFallbackStyle() : ONLINE_STYLE;

  const map = new MapLibreMap({
    container,
    style,
    center: [start.lng, start.lat],
    zoom: preset.zoom,
    pitch: preset.pitch,
    bearing: TRACK.start.headingDeg,
    maxPitch: 82,
    attributionControl: false,
    canvasContextAttributes: { antialias: true },
  });

  const loaded = await new Promise<boolean>((resolve) => {
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), LOAD_TIMEOUT_MS);
    map.once("load", () => {
      window.clearTimeout(timer);
      finish(true);
    });
    map.on("error", () => {
      if (!map.isStyleLoaded()) {
        window.clearTimeout(timer);
        finish(false);
      }
    });
  });

  if (!forceOffline && !loaded) {
    usedFallback = true;
    map.setStyle(createFallbackStyle());
    await new Promise<void>((resolve) => map.once("styledata", () => resolve()));
  }

  if (!usedFallback) {
    hideCommercialPois(map);
    ensure3dBuildings(map);
  }

  map.dragPan.disable();
  map.scrollZoom.disable();
  map.boxZoom.disable();
  map.dragRotate.disable();
  map.keyboard.disable();
  map.doubleClickZoom.disable();
  map.touchZoomRotate.disable();
  applySky(map, "day");

  return { map, usedFallback };
}

export function applySky(map: MapLibreMap, preset: LightPreset | string) {
  const look = typeof preset === "string" && preset in LIGHTS ? LIGHTS[preset as LightPreset] : LIGHTS.day;
  const canvas = map.getCanvas();
  const gradient =
    look.id === "night"
      ? `radial-gradient(1px 1px at 12% 18%, #fff8, transparent), radial-gradient(1px 1px at 72% 22%, #fff6, transparent), radial-gradient(1.5px 1.5px at 44% 12%, #fff7, transparent), linear-gradient(180deg, ${look.sky} 0%, ${look.horizon} 62%, ${look.fogCss} 100%)`
      : `linear-gradient(180deg, ${look.sky} 0%, ${look.horizon} 58%, ${look.fogCss} 100%)`;
  canvas.style.background = "transparent";
  const el = map.getContainer();
  el.style.background = gradient;
  try {
    map.setSky({
      "sky-color": look.sky,
      "horizon-color": look.horizon,
      "fog-color": look.fogCss,
      "sky-horizon-blend": 0.72,
      "horizon-fog-blend": 0.58,
      "fog-ground-blend": 0.42,
      "atmosphere-blend": look.id === "night" ? 0.18 : 0.85,
    });
  } catch {
    /* sky is experimental; CSS gradient remains as fallback */
  }
}
