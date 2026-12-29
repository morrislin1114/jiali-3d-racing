import { Map as MapLibreMap, setWorkerUrl, type StyleSpecification } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { createFallbackStyle } from "./fallbackStyle";
import { TRACK } from "../game/trackData";
import { CAMERA_PRESETS, DEFAULT_CAMERA_PRESET } from "../game/camera";
import { LIGHTS, type LightPreset } from "./lighting";
import {
  OSM_STYLE_URL,
  NLSC_INITIAL_TIMEOUT_MS,
  NLSC_LAYER_ID,
  NLSC_MAXZOOM,
  NLSC_SOURCE_ID,
  NLSC_TILE_SIZE,
  NLSC_TILE_URL,
  consumeBasemapToast,
  createBasemapState,
  isNlscTileUrl,
  markStyleFallback,
  noteNlscTileError,
  noteNlscTileSuccess,
  noteNlscTimeout,
  toggleBasemap,
  type BasemapState,
} from "./basemapManager";

setWorkerUrl(workerUrl);

const LOAD_TIMEOUT_MS = 20000;

export type MapHandle = {
  map: MapLibreMap;
  usedFallback: boolean;
  getBasemapState: () => BasemapState;
  toggleBasemap: () => BasemapState;
  onBasemapChange: (listener: (state: BasemapState, toast: string | null) => void) => void;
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
    try {
      map.setPaintProperty("building-3d", "fill-extrusion-opacity", 0.78);
      map.setPaintProperty("building-3d", "fill-extrusion-color", "#e6d3b4");
    } catch {
      /* style may not support paint overrides */
    }
  }
}

function firstOverlayLayerId(map: MapLibreMap): string | undefined {
  const layers = map.getStyle().layers ?? [];
  const found = layers.find((layer) => layer.type !== "background" && layer.id !== NLSC_LAYER_ID);
  return found?.id;
}

function ensureNlscLayer(map: MapLibreMap) {
  if (!map.getSource(NLSC_SOURCE_ID)) {
    map.addSource(NLSC_SOURCE_ID, {
      type: "raster",
      tiles: [NLSC_TILE_URL],
      tileSize: NLSC_TILE_SIZE,
      maxzoom: NLSC_MAXZOOM,
      attribution: "內政部國土測繪中心",
    });
  }
  if (!map.getLayer(NLSC_LAYER_ID)) {
    const beforeId = firstOverlayLayerId(map);
    map.addLayer(
      {
        id: NLSC_LAYER_ID,
        type: "raster",
        source: NLSC_SOURCE_ID,
        paint: { "raster-opacity": 1, "raster-fade-duration": 0 },
      },
      beforeId,
    );
  }
}

function setGroundFillVisibility(map: MapLibreMap, nlscVisible: boolean) {
  const style = map.getStyle();
  for (const layer of style.layers ?? []) {
    if (layer.id === NLSC_LAYER_ID || layer.id === "building-3d") continue;
    if (
      layer.type === "fill" ||
      layer.type === "background" ||
      layer.type === "symbol" ||
      layer.id.includes("land") ||
      layer.id.includes("park") ||
      layer.id.includes("water")
    ) {
      try {
        map.setLayoutProperty(layer.id, "visibility", nlscVisible ? "none" : "visible");
      } catch {
        /* ignore */
      }
    }
  }
}

function applyBasemapVisibility(map: MapLibreMap, state: BasemapState) {
  if (state.current === "offline") return;
  const nlscOn = state.current === "nlsc";
  try {
    if (map.getLayer(NLSC_LAYER_ID)) {
      map.setLayoutProperty(NLSC_LAYER_ID, "visibility", nlscOn ? "visible" : "none");
    }
    setGroundFillVisibility(map, nlscOn);
    hideCommercialPois(map);
    ensure3dBuildings(map);
  } catch {
    /* style may be swapping */
  }
}

export async function createRaceMap(container: HTMLElement, forceOffline: boolean): Promise<MapHandle> {
  const start = { lng: TRACK.start.lng, lat: TRACK.start.lat };
  const preset = CAMERA_PRESETS[DEFAULT_CAMERA_PRESET];
  let usedFallback = forceOffline;
  let basemap = createBasemapState(forceOffline);
  const listeners = new Set<(state: BasemapState, toast: string | null) => void>();
  const style: string | StyleSpecification = forceOffline ? createFallbackStyle() : OSM_STYLE_URL;

  const emit = () => {
    const consumed = consumeBasemapToast(basemap);
    basemap = consumed.state;
    for (const listener of listeners) listener(basemap, consumed.toast);
  };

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
    basemap = markStyleFallback(basemap);
    map.setStyle(createFallbackStyle());
    await new Promise<void>((resolve) => map.once("styledata", () => resolve()));
  }

  if (!usedFallback) {
    hideCommercialPois(map);
    ensure3dBuildings(map);
    try {
      ensureNlscLayer(map);
      applyBasemapVisibility(map, basemap);
    } catch {
      basemap = noteNlscTimeout({ ...basemap, tilesLoaded: 0 });
      applyBasemapVisibility(map, basemap);
    }

    map.on("error", (event) => {
      const err = event as { error?: { url?: string; message?: string }; sourceId?: string };
      const url = err.error?.url ?? "";
      const sourceId = err.sourceId ?? "";
      if (sourceId === NLSC_SOURCE_ID || isNlscTileUrl(url) || (err.error?.message ?? "").includes("nlsc")) {
        basemap = noteNlscTileError(basemap);
        applyBasemapVisibility(map, basemap);
        emit();
      }
    });

    map.on("data", (event) => {
      const data = event as { sourceId?: string; dataType?: string; tile?: unknown; isSourceLoaded?: boolean };
      if (data.sourceId === NLSC_SOURCE_ID && data.dataType === "source" && data.tile) {
        basemap = noteNlscTileSuccess(basemap);
      }
    });

    window.setTimeout(() => {
      if (basemap.current !== "nlsc" || basemap.nlscFailed) return;
      basemap = noteNlscTimeout(basemap);
      applyBasemapVisibility(map, basemap);
      emit();
    }, NLSC_INITIAL_TIMEOUT_MS);
  }

  map.dragPan.disable();
  map.scrollZoom.disable();
  map.boxZoom.disable();
  map.dragRotate.disable();
  map.keyboard.disable();
  map.doubleClickZoom.disable();
  map.touchZoomRotate.disable();
  applySky(map, "day");

  return {
    map,
    usedFallback,
    getBasemapState: () => basemap,
    toggleBasemap: () => {
      basemap = toggleBasemap(basemap);
      if (!usedFallback) {
        if (basemap.current === "nlsc") {
          try {
            ensureNlscLayer(map);
          } catch {
            basemap = noteNlscTileError(noteNlscTileError(noteNlscTileError(basemap)));
          }
        }
        applyBasemapVisibility(map, basemap);
      }
      emit();
      return basemap;
    },
    onBasemapChange: (listener) => {
      listeners.add(listener);
    },
  };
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
