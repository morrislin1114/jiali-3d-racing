import { describe, expect, it } from "vitest";
import {
  applyCameraPreset,
  CAMERA_PRESETS,
  clampZoom,
  createFollowCamera,
  dampAngleDeg,
  DEFAULT_CAMERA_PRESET,
  nudgeCameraZoom,
  stepFollowCamera,
  ZOOM_MAX,
  ZOOM_MIN,
} from "../game/camera";
import { headingToVec, toLngLat } from "../game/geo";
import { buildTrack } from "../game/track";
import { createCar } from "../game/physics";

describe("free zoom and camera presets", () => {
  const track = buildTrack();
  const car = createCar(track);

  it("defaults to street-level chase and exposes three presets", () => {
    expect(DEFAULT_CAMERA_PRESET).toBe("street");
    expect(CAMERA_PRESETS.overhead.zoom).toBeCloseTo(16.6);
    expect(CAMERA_PRESETS.overhead.pitch).toBeCloseTo(48);
    expect(CAMERA_PRESETS.chase.zoom).toBeCloseTo(18.0);
    expect(CAMERA_PRESETS.chase.pitch).toBeCloseTo(66);
    expect(CAMERA_PRESETS.street.zoom).toBeGreaterThanOrEqual(18.6);
    expect(CAMERA_PRESETS.street.zoom).toBeLessThanOrEqual(19.0);
    expect(CAMERA_PRESETS.street.pitch).toBeGreaterThanOrEqual(72);
    expect(CAMERA_PRESETS.street.pitch).toBeLessThanOrEqual(75);
    expect(CAMERA_PRESETS.street.lookAheadM).toBeGreaterThanOrEqual(16);
    expect(CAMERA_PRESETS.street.lookAheadM).toBeLessThanOrEqual(26);
    const cam = createFollowCamera(car, track.origin);
    expect(cam.presetId).toBe("street");
    expect(cam.zoom).toBeCloseTo(CAMERA_PRESETS.street.zoom);
    expect(cam.pitch).toBeCloseTo(CAMERA_PRESETS.street.pitch);
  });

  it("clamps zoom to 16.0–19.8", () => {
    expect(ZOOM_MIN).toBe(16.0);
    expect(ZOOM_MAX).toBe(19.8);
    expect(clampZoom(12)).toBe(16.0);
    expect(clampZoom(22)).toBe(19.8);
    expect(clampZoom(17.4)).toBe(17.4);
    let cam = createFollowCamera(car, track.origin);
    cam = nudgeCameraZoom(cam, 4);
    expect(cam.zoom).toBe(19.8);
    cam = nudgeCameraZoom(cam, -10);
    expect(cam.zoom).toBe(16.0);
  });

  it("retains the user zoom offset across follow steps and preset switches", () => {
    let cam = createFollowCamera(car, track.origin);
    cam = nudgeCameraZoom(cam, -0.6);
    expect(cam.zoom).toBeCloseTo(CAMERA_PRESETS.street.zoom - 0.6);
    expect(cam.zoomOffset).toBeCloseTo(-0.6);
    for (let i = 0; i < 20; i++) {
      cam = stepFollowCamera(cam, { ...car, headingDeg: car.headingDeg + i }, track.origin, 0.05);
    }
    expect(cam.zoom).toBeCloseTo(CAMERA_PRESETS.street.zoom - 0.6);
    cam = applyCameraPreset(cam, "overhead");
    expect(cam.presetId).toBe("overhead");
    expect(cam.zoom).toBeCloseTo(16.0);
    cam = applyCameraPreset(cam, "chase");
    expect(cam.zoom).toBeCloseTo(CAMERA_PRESETS.chase.zoom - 0.6);
    expect(cam.zoomOffset).toBeCloseTo(-0.6);
  });

  it("looks ahead of the car so the street chase keeps the player in the foreground", () => {
    let cam = createFollowCamera(car, track.origin);
    for (let i = 0; i < 40; i++) cam = stepFollowCamera(cam, car, track.origin, 0.05);
    const carLl = toLngLat(track.origin, car);
    const fwd = headingToVec(car.headingDeg);
    const ahead = toLngLat(track.origin, {
      x: car.x + fwd.x * CAMERA_PRESETS.street.lookAheadM,
      y: car.y + fwd.y * CAMERA_PRESETS.street.lookAheadM,
    });
    const distCam = Math.hypot(cam.lng - carLl.lng, cam.lat - carLl.lat);
    const distAhead = Math.hypot(cam.lng - ahead.lng, cam.lat - ahead.lat);
    expect(distAhead).toBeLessThan(distCam);
    expect(CAMERA_PRESETS.chase.lookAheadM).toBeGreaterThan(0);
  });

  it("damps bearing across the ±180° wrap", () => {
    const next = dampAngleDeg(170, -170, 0.05, 5.8);
    expect(next).toBeGreaterThan(170);
    expect(next).toBeLessThan(180);
    let cam = createFollowCamera({ ...car, headingDeg: 170 }, track.origin);
    cam = { ...cam, bearing: 170 };
    cam = stepFollowCamera(cam, { ...car, headingDeg: -170 }, track.origin, 0.05);
    const delta = Math.abs((((cam.bearing - 170) % 360) + 540) % 360 - 180);
    expect(delta).toBeLessThan(20);
    expect(Math.abs(cam.bearing)).toBeGreaterThan(160);
  });
});
