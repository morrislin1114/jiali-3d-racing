import { clamp, headingToVec, lerp, lerpAngleDeg, toLngLat, type LngLat } from "./geo";

export const ZOOM_MIN = 16.0;
export const ZOOM_MAX = 19.8;

export type CameraPresetId = "overhead" | "chase" | "street";

export type CameraPreset = {
  id: CameraPresetId;
  label: string;
  zoom: number;
  pitch: number;
  lookAheadM: number;
};

export const CAMERA_PRESETS: Record<CameraPresetId, CameraPreset> = {
  overhead: { id: "overhead", label: "鳥瞰", zoom: 16.6, pitch: 48, lookAheadM: 8 },
  chase: { id: "chase", label: "標準追尾", zoom: 18.0, pitch: 66, lookAheadM: 18 },
  street: { id: "street", label: "貼地街景追尾", zoom: 19.0, pitch: 72, lookAheadM: 20 },
};

export const DEFAULT_CAMERA_PRESET: CameraPresetId = "street";

export type FollowCameraState = {
  presetId: CameraPresetId;
  zoom: number;
  pitch: number;
  zoomOffset: number;
  bearing: number;
  lng: number;
  lat: number;
  nitroPull: number;
};

export function clampZoom(zoom: number): number {
  return clamp(zoom, ZOOM_MIN, ZOOM_MAX);
}

export function dampFactor(dt: number, lambda: number): number {
  return 1 - Math.exp(-lambda * Math.max(0, dt));
}

export function dampAngleDeg(current: number, target: number, dt: number, lambda: number): number {
  return lerpAngleDeg(current, target, dampFactor(dt, lambda));
}

export function lookAheadPoint(
  car: { x: number; y: number; headingDeg: number },
  lookAheadM: number,
): { x: number; y: number } {
  const fwd = headingToVec(car.headingDeg);
  return { x: car.x + fwd.x * lookAheadM, y: car.y + fwd.y * lookAheadM };
}

export function createFollowCamera(
  car: { x: number; y: number; headingDeg: number },
  origin: LngLat,
  presetId: CameraPresetId = DEFAULT_CAMERA_PRESET,
): FollowCameraState {
  const preset = CAMERA_PRESETS[presetId];
  const ll = toLngLat(origin, lookAheadPoint(car, preset.lookAheadM));
  return {
    presetId,
    zoom: preset.zoom,
    pitch: preset.pitch,
    zoomOffset: 0,
    bearing: car.headingDeg,
    lng: ll.lng,
    lat: ll.lat,
    nitroPull: 0,
  };
}

export function applyCameraPreset(state: FollowCameraState, presetId: CameraPresetId): FollowCameraState {
  const preset = CAMERA_PRESETS[presetId];
  const zoom = clampZoom(preset.zoom + state.zoomOffset);
  return {
    ...state,
    presetId,
    zoom,
    zoomOffset: zoom - preset.zoom,
    pitch: preset.pitch,
  };
}

export function nudgeCameraZoom(state: FollowCameraState, delta: number): FollowCameraState {
  const preset = CAMERA_PRESETS[state.presetId];
  const zoom = clampZoom(state.zoom + delta);
  return {
    ...state,
    zoom,
    zoomOffset: zoom - preset.zoom,
  };
}

export function setCameraZoom(state: FollowCameraState, zoom: number): FollowCameraState {
  return nudgeCameraZoom(state, zoom - state.zoom);
}

export function effectiveCameraZoom(state: FollowCameraState): number {
  return clampZoom(state.zoom + state.nitroPull);
}

export function stepFollowCamera(
  state: FollowCameraState,
  car: { x: number; y: number; headingDeg: number; boosting?: boolean },
  origin: LngLat,
  dt: number,
): FollowCameraState {
  const preset = CAMERA_PRESETS[state.presetId];
  const target = toLngLat(origin, lookAheadPoint(car, preset.lookAheadM));
  const posT = dampFactor(dt, 7.2);
  const pitchT = dampFactor(dt, 5.4);
  const pullTarget = car.boosting ? -0.32 : 0;
  const pullT = dampFactor(dt, 4.6);
  return {
    ...state,
    bearing: dampAngleDeg(state.bearing, car.headingDeg, dt, 5.8),
    lng: lerp(state.lng, target.lng, posT),
    lat: lerp(state.lat, target.lat, posT),
    pitch: lerp(state.pitch, preset.pitch, pitchT),
    zoom: clampZoom(state.zoom),
    nitroPull: lerp(state.nitroPull, pullTarget, pullT),
  };
}
