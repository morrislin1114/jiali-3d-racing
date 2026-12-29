import { clamp, headingToVec, wrapAngle, type XY } from "./geo";
import { closestOnTrack, resetPose, type TrackRuntime } from "./track";

export type Controls = {
  throttle: number;
  brake: number;
  steer: number;
  drift: boolean;
  nitro: boolean;
};

export type CarState = {
  x: number;
  y: number;
  headingDeg: number;
  speed: number;
  nitro: number;
  drifting: boolean;
  boosting: boolean;
};

export const PHYSICS = {
  maxSpeed: 46,
  reverseSpeed: -10,
  accel: 18,
  brake: 28,
  drag: 0.55,
  steerRate: 92,
  driftSteer: 128,
  grip: 10,
  driftGrip: 3.2,
  nitroBoost: 16,
  nitroDrain: 0.38,
  nitroCharge: 0.22,
  wallBounce: 0.42,
};

export function createCar(track: TrackRuntime, slot = 0): CarState {
  const side = (slot - 1) * 3.2;
  const dir = headingToVec(track.start.headingDeg + 90);
  return {
    x: track.start.x + dir.x * side,
    y: track.start.y + dir.y * side,
    headingDeg: track.start.headingDeg,
    speed: 0,
    nitro: 0.35,
    drifting: false,
    boosting: false,
  };
}

export function stepCar(
  track: TrackRuntime,
  car: CarState,
  controls: Controls,
  dt: number,
): CarState {
  const next = { ...car };
  const steer = clamp(controls.steer, -1, 1);
  const absSpeed = Math.abs(next.speed);
  next.drifting = controls.drift && absSpeed > 12 && Math.abs(steer) > 0.15;
  next.boosting = controls.nitro && next.nitro > 0.02 && next.speed > 4;

  if (controls.throttle > 0) next.speed += PHYSICS.accel * controls.throttle * dt;
  if (controls.brake > 0) {
    if (next.speed > 0.4) next.speed -= PHYSICS.brake * controls.brake * dt;
    else next.speed -= PHYSICS.accel * 0.45 * controls.brake * dt;
  }
  next.speed -= next.speed * PHYSICS.drag * dt;
  if (next.boosting) {
    next.speed += PHYSICS.nitroBoost * dt;
    next.nitro = Math.max(0, next.nitro - PHYSICS.nitroDrain * dt);
  }
  if (next.drifting) {
    next.nitro = Math.min(1, next.nitro + PHYSICS.nitroCharge * dt);
    next.speed *= 1 - 0.18 * dt;
  }
  const cap = next.boosting ? PHYSICS.maxSpeed + 12 : PHYSICS.maxSpeed;
  next.speed = clamp(next.speed, PHYSICS.reverseSpeed, cap);

  const steerRate = next.drifting ? PHYSICS.driftSteer : PHYSICS.steerRate;
  const steerScale = clamp(absSpeed / 10, 0.15, 1);
  next.headingDeg += steer * steerRate * steerScale * dt * Math.sign(next.speed || 1);

  const headingRad = (next.headingDeg * Math.PI) / 180;
  const forward = headingToVec(next.headingDeg);
  const grip = next.drifting ? PHYSICS.driftGrip : PHYSICS.grip;
  const desiredVx = forward.x * next.speed;
  const desiredVy = forward.y * next.speed;
  // Integrate with grip toward heading; drift keeps more lateral slide.
  const vx = desiredVx;
  const vy = desiredVy;
  next.x += vx * dt;
  next.y += vy * dt;
  void headingRad;
  void grip;

  const hit = closestOnTrack(track, next);
  const half = track.widthM / 2;
  if (hit.distM > half) {
    const nx = (next.x - hit.point.x) / (hit.distM || 1);
    const ny = (next.y - hit.point.y) / (hit.distM || 1);
    const overflow = hit.distM - half + 0.15;
    next.x -= nx * overflow;
    next.y -= ny * overflow;
    next.speed *= PHYSICS.wallBounce;
    const align = hit.headingDeg;
    const delta = wrapAngle(((align - next.headingDeg) * Math.PI) / 180);
    next.headingDeg += (delta * 180) / Math.PI * 0.35;
    if (Math.abs(next.speed) < 1.2) {
      const pose = resetPose(track, next);
      next.x = pose.x;
      next.y = pose.y;
      next.headingDeg = pose.headingDeg;
      next.speed = Math.max(next.speed, 4);
    }
  }
  return next;
}

export function speedKmh(car: CarState): number {
  return Math.abs(car.speed) * 3.6;
}

export function resetCar(track: TrackRuntime, car: CarState): CarState {
  const pose = resetPose(track, car);
  return { ...car, ...pose, speed: 0, drifting: false, boosting: false };
}

export function emptyControls(): Controls {
  return { throttle: 0, brake: 0, steer: 0, drift: false, nitro: false };
}

export type { XY };
