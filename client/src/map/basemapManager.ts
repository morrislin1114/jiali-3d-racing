export const NLSC_TILE_URL =
  "https://wmts.nlsc.gov.tw/wmts/PHOTO2/default/GoogleMapsCompatible/{z}/{y}/{x}";
export const NLSC_SOURCE_ID = "nlsc-photo";
export const NLSC_LAYER_ID = "nlsc-photo";
export const NLSC_TILE_SIZE = 256;
export const NLSC_MAXZOOM = 18;
export const NLSC_INITIAL_TIMEOUT_MS = 12000;
export const NLSC_CONSECUTIVE_ERROR_LIMIT = 3;
export const OSM_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

export type BasemapId = "nlsc" | "osm" | "offline";

export type BasemapState = {
  current: BasemapId;
  preferred: "nlsc" | "osm";
  forceOffline: boolean;
  nlscFailed: boolean;
  consecutiveErrors: number;
  tilesLoaded: number;
  fallbackEvents: number;
  toast: string | null;
  watching: boolean;
};

export const NLSC_FALLBACK_TOAST = "航照圖資暫時無法載入，已切換為街道地圖";
export const NLSC_TIMEOUT_TOAST = "航照圖資逾時，已切換為街道地圖";
export const NLSC_RETRY_BLOCKED_TOAST = "航照圖資目前無法使用，已維持街道地圖";

export function createBasemapState(forceOffline: boolean): BasemapState {
  if (forceOffline) {
    return {
      current: "offline",
      preferred: "osm",
      forceOffline: true,
      nlscFailed: false,
      consecutiveErrors: 0,
      tilesLoaded: 0,
      fallbackEvents: 0,
      toast: null,
      watching: false,
    };
  }
  return {
    current: "nlsc",
    preferred: "nlsc",
    forceOffline: false,
    nlscFailed: false,
    consecutiveErrors: 0,
    tilesLoaded: 0,
    fallbackEvents: 0,
    toast: null,
    watching: true,
  };
}

export function basemapToggleLabel(state: BasemapState): string {
  if (state.current === "nlsc") return "底圖：航照實景";
  return "底圖：街道地圖";
}

export function isNlscTileUrl(url: string | undefined | null): boolean {
  return !!url && url.includes("wmts.nlsc.gov.tw");
}

function applyOsmFallback(state: BasemapState, toast: string): BasemapState {
  if (state.forceOffline) {
    return { ...state, current: "offline", watching: false, toast: null };
  }
  if (state.nlscFailed && state.current !== "nlsc") {
    return { ...state, watching: false, consecutiveErrors: 0 };
  }
  return {
    ...state,
    current: "osm",
    preferred: "osm",
    nlscFailed: true,
    consecutiveErrors: 0,
    watching: false,
    fallbackEvents: state.fallbackEvents + 1,
    toast,
  };
}

export function toggleBasemap(state: BasemapState): BasemapState {
  if (state.forceOffline || state.current === "offline") return state;
  if (state.current === "nlsc") {
    return {
      ...state,
      current: "osm",
      preferred: "osm",
      watching: false,
      toast: null,
    };
  }
  if (state.nlscFailed) {
    return {
      ...state,
      current: "osm",
      preferred: "osm",
      watching: false,
      toast: NLSC_RETRY_BLOCKED_TOAST,
    };
  }
  return {
    ...state,
    current: "nlsc",
    preferred: "nlsc",
    consecutiveErrors: 0,
    watching: true,
    toast: null,
  };
}

export function noteNlscTileSuccess(state: BasemapState): BasemapState {
  if (state.forceOffline || state.current !== "nlsc" || state.nlscFailed) return state;
  return {
    ...state,
    tilesLoaded: state.tilesLoaded + 1,
    consecutiveErrors: 0,
  };
}

export function noteNlscTileError(state: BasemapState): BasemapState {
  if (state.forceOffline || state.nlscFailed) {
    return { ...state, watching: false };
  }
  if (state.current !== "nlsc") return state;
  const consecutiveErrors = state.consecutiveErrors + 1;
  const next = { ...state, consecutiveErrors };
  if (consecutiveErrors >= NLSC_CONSECUTIVE_ERROR_LIMIT) {
    return applyOsmFallback(next, NLSC_FALLBACK_TOAST);
  }
  return next;
}

export function noteNlscTimeout(state: BasemapState): BasemapState {
  if (state.forceOffline || state.current !== "nlsc" || state.nlscFailed) return state;
  if (state.tilesLoaded > 0) {
    return { ...state, watching: false };
  }
  return applyOsmFallback(state, NLSC_TIMEOUT_TOAST);
}

export function consumeBasemapToast(state: BasemapState): { state: BasemapState; toast: string | null } {
  return { state: { ...state, toast: null }, toast: state.toast };
}

export function markStyleFallback(state: BasemapState): BasemapState {
  return {
    ...state,
    current: "offline",
    preferred: "osm",
    watching: false,
    toast: state.forceOffline ? null : "線上底圖暫時無法載入，已切換為離線地圖",
  };
}
