import type { StyleSpecification } from "maplibre-gl";
import { FALLBACK_BUILDINGS, FALLBACK_PARKS, FALLBACK_ROADS } from "./fallbackGeojson";
import { TRACK } from "../game/trackData";

export function createFallbackStyle(): StyleSpecification {
  const trackLine = {
    type: "FeatureCollection" as const,
    features: [
      {
        type: "Feature" as const,
        properties: {},
        geometry: {
          type: "LineString" as const,
          coordinates: TRACK.nodes.map((n) => [n[0], n[1]]),
        },
      },
    ],
  };

  return {
    version: 8,
    name: "jiali-offline-fallback",
    sources: {
      roads: { type: "geojson", data: FALLBACK_ROADS as never },
      buildings: { type: "geojson", data: FALLBACK_BUILDINGS as never },
      parks: { type: "geojson", data: FALLBACK_PARKS as never },
      track: { type: "geojson", data: trackLine },
    },
    layers: [
      {
        id: "bg",
        type: "background",
        paint: { "background-color": "#c4b8a4" },
      },
      {
        id: "parks",
        type: "fill",
        source: "parks",
        paint: { "fill-color": "#8fbf7a", "fill-opacity": 0.85 },
      },
      {
        id: "roads-casing",
        type: "line",
        source: "roads",
        paint: {
          "line-color": "#8d8478",
          "line-width": ["interpolate", ["linear"], ["zoom"], 14, 4, 18, 16],
        },
      },
      {
        id: "roads",
        type: "line",
        source: "roads",
        paint: {
          "line-color": "#4a4e54",
          "line-width": ["interpolate", ["linear"], ["zoom"], 14, 2.5, 18, 11],
        },
      },
      {
        id: "buildings-3d",
        type: "fill-extrusion",
        source: "buildings",
        paint: {
          "fill-extrusion-color": "#cbbba6",
          "fill-extrusion-height": ["get", "height"],
          "fill-extrusion-base": ["get", "base"],
          "fill-extrusion-opacity": 0.88,
        },
      },
      {
        id: "track-guide",
        type: "line",
        source: "track",
        paint: {
          "line-color": "#2f3338",
          "line-width": ["interpolate", ["linear"], ["zoom"], 14, 10, 18, 28],
          "line-opacity": 0.98,
        },
      },
    ],
  };
}
