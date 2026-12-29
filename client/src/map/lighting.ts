export type LightPreset = "day" | "sunset" | "night";

export type LightLook = {
  id: LightPreset;
  label: string;
  sky: string;
  horizon: string;
  fogCss: string;
  fog: number;
  ambient: number;
  sun: number;
  sunColor: number;
  hemiSky: number;
  hemiGround: number;
  exposure: number;
  lampGlow: number;
};

export const LIGHTS: Record<LightPreset, LightLook> = {
  day: {
    id: "day",
    label: "白天",
    sky: "#4ea3e0",
    horizon: "#cfe8f8",
    fogCss: "#d7ebf6",
    fog: 0xb9d8ef,
    ambient: 0.85,
    sun: 1.15,
    sunColor: 0xfff4d6,
    hemiSky: 0xcfe8ff,
    hemiGround: 0x6b7c59,
    exposure: 1.05,
    lampGlow: 0.05,
  },
  sunset: {
    id: "sunset",
    label: "夕陽",
    sky: "#e07a3d",
    horizon: "#f6c48a",
    fogCss: "#e8a56a",
    fog: 0xe09a6a,
    ambient: 0.55,
    sun: 0.95,
    sunColor: 0xff9a4a,
    hemiSky: 0xffc08a,
    hemiGround: 0x5a3a32,
    exposure: 0.95,
    lampGlow: 0.45,
  },
  night: {
    id: "night",
    label: "夜景",
    sky: "#071428",
    horizon: "#163056",
    fogCss: "#0c1a30",
    fog: 0x0b1a2c,
    ambient: 0.22,
    sun: 0.18,
    sunColor: 0x9bb7ff,
    hemiSky: 0x1b2c4a,
    hemiGround: 0x0a1018,
    exposure: 0.72,
    lampGlow: 1.15,
  },
};

export function nextLight(current: LightPreset): LightPreset {
  if (current === "day") return "sunset";
  if (current === "sunset") return "night";
  return "day";
}
