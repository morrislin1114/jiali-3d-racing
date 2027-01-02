import { clamp, headingToVec, lerp, lerpAngleDeg } from "./geo";
import type { CarState } from "./physics";

export type CameraPresetId = "overhead" | "chase" | "street";

export type FollowCameraState = {
  presetId: CameraPresetId;
  fov: number;
  distance: number;
  height: number;
  lookAhead: number;
  headingDeg: number;
  x: number;
  y: number;
};

export const CAMERA_PRESETS: Record<CameraPresetId, { label: string; distance: number; height: number; lookAhead: number }> = {
  overhead: { label: "鳥瞰", distance: 28, height: 26, lookAhead: 6 },
  chase: { label: "標準追尾", distance: 11.5, height: 5.2, lookAhead: 10 },
  street: { label: "貼地街景", distance: 8.2, height: 3.1, lookAhead: 12 },
};

export const DEFAULT_CAMERA_PRESET: CameraPresetId = "chase";
export const FOV_BASE = 60;
export const FOV_NITRO = 74;

export function createFollowCamera(car: CarState, preset: CameraPresetId = DEFAULT_CAMERA_PRESET): FollowCameraState {
  const p = CAMERA_PRESETS[preset];
  return {
    presetId: preset,
    fov: FOV_BASE,
    distance: p.distance,
    height: p.height,
    lookAhead: p.lookAhead,
    headingDeg: car.headingDeg,
    x: car.x,
    y: car.y,
  };
}

export function cycleCamera(preset: CameraPresetId): CameraPresetId {
  if (preset === "chase") return "street";
  if (preset === "street") return "overhead";
  return "chase";
}

export function stepFollowCamera(cam: FollowCameraState, car: CarState, dt: number, nitro: boolean): FollowCameraState {
  const p = CAMERA_PRESETS[cam.presetId];
  const compact = typeof window !== "undefined" && window.innerHeight < 500;
  const k = 1 - Math.exp(-6.2 * dt);
  const headingDeg = lerpAngleDeg(cam.headingDeg, car.headingDeg, k);
  const fovTarget = nitro ? FOV_NITRO : FOV_BASE;
  return {
    ...cam,
    headingDeg,
    x: lerp(cam.x, car.x, k),
    y: lerp(cam.y, car.y, k),
    distance: lerp(cam.distance, compact ? p.distance + 2.4 : p.distance, k),
    height: lerp(cam.height, compact ? p.height + 1.6 : p.height, k),
    lookAhead: compact ? p.lookAhead + 4 : p.lookAhead,
    fov: lerp(cam.fov, fovTarget, 1 - Math.exp(-5 * dt)),
  };
}

export function cameraWorldPose(cam: FollowCameraState): {
  x: number;
  y: number;
  z: number;
  lookX: number;
  lookY: number;
  lookZ: number;
} {
  const back = headingToVec(cam.headingDeg + 180);
  const fwd = headingToVec(cam.headingDeg);
  return {
    x: cam.x + back.x * cam.distance,
    y: cam.height,
    z: -(cam.y + back.y * cam.distance),
    lookX: cam.x + fwd.x * cam.lookAhead,
    lookY: 1.2,
    lookZ: -(cam.y + fwd.y * cam.lookAhead),
  };
}

export function clampFov(fov: number): number {
  return clamp(fov, 50, 80);
}
