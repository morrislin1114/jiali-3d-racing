export type ThemeId = "sunset" | "night";

export type ThemePalette = {
  id: ThemeId;
  label: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunDisc: string;
  moonDisc: string;
  keyColor: string;
  keyIntensity: number;
  keyElevationDeg: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fogColor: number;
  fogDensity: number;
  exposure: number;
  asphalt: string;
  asphaltRoughness: number;
  asphaltMetalness: number;
  yellowLine: string;
  yellowEmissive: string;
  yellowEmissiveIntensity: number;
  whiteMark: string;
  sidewalk: string;
  treeA: string;
  treeB: string;
  treeC: string;
  ground: string;
  buildingArcade: string;
  windowLitA: string;
  windowLitB: string;
  windowLitRatio: number;
  streetlightHalo: string;
  streetlightIntensity: number;
  facade: string[];
  lightbox: string[];
  waterTower: string;
  metalRoof: string;
};

export const THEMES: Record<ThemeId, ThemePalette> = {
  sunset: {
    id: "sunset",
    label: "台南黃金夕陽",
    skyTop: "#2B4C7E",
    skyMid: "#D97B54",
    skyBottom: "#FFD18C",
    sunDisc: "#FFF5D6",
    moonDisc: "#E8EEF8",
    keyColor: "#FFB86B",
    keyIntensity: 2.4,
    keyElevationDeg: 18,
    hemiSky: "#FFE3B8",
    hemiGround: "#4E403B",
    hemiIntensity: 0.95,
    fogColor: 0xe8b282,
    fogDensity: 0.0018,
    exposure: 1.08,
    asphalt: "#343840",
    asphaltRoughness: 0.78,
    asphaltMetalness: 0.04,
    yellowLine: "#F5B731",
    yellowEmissive: "#000000",
    yellowEmissiveIntensity: 0,
    whiteMark: "#F5F2EB",
    sidewalk: "#C8BEB0",
    treeA: "#3D6B47",
    treeB: "#558B55",
    treeC: "#78A85E",
    ground: "#6E7A52",
    buildingArcade: "#3A3532",
    windowLitA: "#FFE7A8",
    windowLitB: "#9EE6FF",
    windowLitRatio: 0.12,
    streetlightHalo: "#FFB454",
    streetlightIntensity: 0.15,
    facade: ["#EAE0D0", "#C9C3B8", "#D4896A", "#8B9EB0", "#C7B3A3"],
    lightbox: ["#D94E41", "#2FA4A9", "#E89B3C"],
    waterTower: "#C7CFD6",
    metalRoof: "#5E7485",
  },
  night: {
    id: "night",
    label: "台灣霓虹夜景",
    skyTop: "#090D1A",
    skyMid: "#151E36",
    skyBottom: "#28224A",
    sunDisc: "#FFF5D6",
    moonDisc: "#E8F1FF",
    keyColor: "#8BB8FF",
    keyIntensity: 0.85,
    keyElevationDeg: 42,
    hemiSky: "#3A528C",
    hemiGround: "#1A1626",
    hemiIntensity: 0.65,
    fogColor: 0x14192e,
    fogDensity: 0.0024,
    exposure: 1.15,
    asphalt: "#1D212B",
    asphaltRoughness: 0.42,
    asphaltMetalness: 0.15,
    yellowLine: "#FFD24C",
    yellowEmissive: "#FFD24C",
    yellowEmissiveIntensity: 0.35,
    whiteMark: "#F5F2EB",
    sidewalk: "#3F3A34",
    treeA: "#1F3B36",
    treeB: "#1F3B36",
    treeC: "#274840",
    ground: "#243028",
    buildingArcade: "#1A1822",
    windowLitA: "#FFE7A8",
    windowLitB: "#9EE6FF",
    windowLitRatio: 0.45,
    streetlightHalo: "#FFB454",
    streetlightIntensity: 1.35,
    facade: ["#4A5160", "#3E4554", "#5A4A46", "#3C4C5C", "#4A443E"],
    lightbox: ["#D94E41", "#2FA4A9", "#E89B3C"],
    waterTower: "#8A949C",
    metalRoof: "#3A4A58",
  },
};

export const LANDMARK_COLORS = {
  roundaboutCurb: "#D4C8B8",
  roundaboutGlow: "#FFC857",
  roundaboutGreen: "#4A7C4E",
  fountain: "#E5DEC9",
  waterJet: "#B8E8FF",
  waterNight: "#38BDF8",
  templePillar: "#B82925",
  templeRoof: "#C84B2A",
  templeGold: "#F2B830",
  templeCeladon: "#2E8B7D",
  templePlinth: "#EDE5D6",
  lantern: "#FFD166",
  brickA: "#9E4433",
  brickB: "#863729",
  tileRoof: "#464A52",
  archedWindow: "#EAE2D6",
  stackBand: "#D9CBB8",
  loco: "#264D3B",
  carriage: "#E6A835",
  medicalWhite: "#F2F5F8",
  medicalGlass: "#3B7EA1",
  medicalLouver: "#8CC0DE",
} as const;

export function nextTheme(id: ThemeId): ThemeId {
  return id === "sunset" ? "night" : "sunset";
}
