import { Map as MapLibreMap, setWorkerUrl, type StyleSpecification } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { createFallbackStyle } from "./fallbackStyle";
import { TRACK } from "../game/trackData";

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
  let usedFallback = forceOffline;
  const style: string | StyleSpecification = forceOffline ? createFallbackStyle() : ONLINE_STYLE;

  const map = new MapLibreMap({
    container,
    style,
    center: [start.lng, start.lat],
    zoom: 17.7,
    pitch: 64,
    bearing: TRACK.start.headingDeg,
    maxPitch: 75,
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

  return { map, usedFallback };
}

export function applySky(map: MapLibreMap, color: string) {
  const canvas = map.getCanvas();
  canvas.style.background = color;
  const el = map.getContainer();
  el.style.background = color;
}
