import { describe, expect, it } from "vitest";
import {
  NLSC_CONSECUTIVE_ERROR_LIMIT,
  NLSC_MAXZOOM,
  NLSC_TILE_SIZE,
  NLSC_TILE_URL,
  basemapToggleLabel,
  createBasemapState,
  noteNlscTileError,
  noteNlscTileSuccess,
  noteNlscTimeout,
  toggleBasemap,
} from "../map/basemapManager";

describe("NLSC basemap state machine", () => {
  it("uses the official WMTS PHOTO2 URL with z/y/x order, 256px tiles, and maxzoom 18", () => {
    expect(NLSC_TILE_URL).toBe(
      "https://wmts.nlsc.gov.tw/wmts/PHOTO2/default/GoogleMapsCompatible/{z}/{y}/{x}",
    );
    expect(NLSC_TILE_SIZE).toBe(256);
    expect(NLSC_MAXZOOM).toBe(18);
  });

  it("defaults online sessions to NLSC aerial imagery and keeps offline fallback", () => {
    const online = createBasemapState(false);
    expect(online.current).toBe("nlsc");
    expect(basemapToggleLabel(online)).toBe("底圖：航照實景");
    const offline = createBasemapState(true);
    expect(offline.current).toBe("offline");
    expect(toggleBasemap(offline).current).toBe("offline");
  });

  it("toggles between nlsc and osm without leaving a blank state", () => {
    let state = createBasemapState(false);
    state = toggleBasemap(state);
    expect(state.current).toBe("osm");
    expect(basemapToggleLabel(state)).toBe("底圖：街道地圖");
    state = toggleBasemap(state);
    expect(state.current).toBe("nlsc");
    expect(basemapToggleLabel(state)).toBe("底圖：航照實景");
  });

  it("falls back to OSM after consecutive NLSC tile errors and does not loop", () => {
    let state = createBasemapState(false);
    for (let i = 0; i < NLSC_CONSECUTIVE_ERROR_LIMIT; i++) {
      state = noteNlscTileError(state);
    }
    expect(state.current).toBe("osm");
    expect(state.nlscFailed).toBe(true);
    expect(state.fallbackEvents).toBe(1);
    expect(state.toast).toMatch(/街道地圖/);
    const afterMoreErrors = noteNlscTileError(noteNlscTileError(state));
    expect(afterMoreErrors.fallbackEvents).toBe(1);
    expect(afterMoreErrors.current).toBe("osm");
    const retry = toggleBasemap(afterMoreErrors);
    expect(retry.current).toBe("osm");
    expect(retry.fallbackEvents).toBe(1);
  });

  it("times out to OSM when no NLSC tile arrives, and ignores timeout after a successful tile", () => {
    const timedOut = noteNlscTimeout(createBasemapState(false));
    expect(timedOut.current).toBe("osm");
    expect(timedOut.nlscFailed).toBe(true);
    expect(timedOut.fallbackEvents).toBe(1);

    let healthy = createBasemapState(false);
    healthy = noteNlscTileSuccess(healthy);
    healthy = noteNlscTimeout(healthy);
    expect(healthy.current).toBe("nlsc");
    expect(healthy.nlscFailed).toBe(false);
    expect(healthy.fallbackEvents).toBe(0);
  });
});
