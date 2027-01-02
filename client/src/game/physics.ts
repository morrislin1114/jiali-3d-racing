import { clamp, headingToVec, type XY } from "./geo";
import { resolveTrafficBump, resolveWorldCollision } from "../world/collision";
import { resetPose, type TrackRuntime } from "./track";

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
  vx: number;
  vy: number;
  nitro: number;
  drifting: boolean;
  boosting: boolean;
  steerCurrent: number;
  driftCharge: number;
  spark: boolean;
  wallHit: boolean;
};

export type TrafficPose = { x: number; y: number };

export const PHYSICS = {
  maxSpeed: 34.5,
  nitroMaxSpeed: 43.1,
  reverseSpeed: -10,
  accel: 18.2,
  brake: 28,
  drag: 0.48,
  steerRate: 86,
  driftSteer: 124,
  steerSmooth: 8.2,
  grip: 11.5,
  driftGrip: 2.6,
  nitroBoost: 15.5,
  nitroDrain: 0.36,
  nitroCharge: 0.18,
  driftReleaseBoost: 6.4,
};

export function approachSteer(current: number, target: number, dt: number, rate = PHYSICS.steerSmooth): number {
  const t = 1 - Math.exp(-rate * Math.max(0, dt));
  return current + (clamp(target, -1, 1) - current) * t;
}

export function createCar(track: TrackRuntime, slot = 0): CarState {
  const side = (slot - 1) * 3.2;
  const dir = headingToVec(track.start.headingDeg + 90);
  const heading = track.start.headingDeg;
  return {
    x: track.start.x + dir.x * side,
    y: track.start.y + dir.y * side,
    headingDeg: heading,
    speed: 0,
    vx: 0,
    vy: 0,
    nitro: 0.4,
    drifting: false,
    boosting: false,
    steerCurrent: 0,
    driftCharge: 0,
    spark: false,
    wallHit: false,
  };
}

export function stepCar(
  track: TrackRuntime,
  car: CarState,
  controls: Controls,
  dt: number,
  traffic: TrafficPose[] = [],
): CarState {
  const next: CarState = { ...car, spark: false, wallHit: false };
  next.steerCurrent = approachSteer(next.steerCurrent, controls.steer, dt);
  const steer = next.steerCurrent;
  const absSpeed = Math.hypot(next.vx, next.vy);
  const wasDrifting = next.drifting;
  next.drifting = controls.drift && absSpeed > 11 && Math.abs(steer) > 0.12;
  next.boosting = controls.nitro && next.nitro > 0.02 && absSpeed > 3.5;

  const headingNow = headingToVec(next.headingDeg);
  let throttleSpeed = next.vx * headingNow.x + next.vy * headingNow.y;
  if (Math.abs(throttleSpeed) < 0.2) throttleSpeed = next.speed;
  if (controls.throttle > 0) throttleSpeed += PHYSICS.accel * controls.throttle * dt;
  if (controls.brake > 0) {
    if (throttleSpeed > 0.4) throttleSpeed -= PHYSICS.brake * controls.brake * dt;
    else throttleSpeed -= PHYSICS.accel * 0.45 * controls.brake * dt;
  }
  throttleSpeed -= throttleSpeed * PHYSICS.drag * dt;
  if (next.boosting) {
    throttleSpeed += PHYSICS.nitroBoost * dt;
    next.nitro = Math.max(0, next.nitro - PHYSICS.nitroDrain * dt);
  }
  if (next.drifting) {
    next.nitro = Math.min(1, next.nitro + PHYSICS.nitroCharge * dt);
    next.driftCharge = Math.min(1, next.driftCharge + dt * 0.55);
    throttleSpeed *= 1 - 0.12 * dt;
  } else if (wasDrifting && next.driftCharge > 0.18) {
    throttleSpeed += PHYSICS.driftReleaseBoost * next.driftCharge;
    next.driftCharge = 0;
  } else {
    next.driftCharge = Math.max(0, next.driftCharge - dt * 0.8);
  }
  const cap = next.boosting ? PHYSICS.nitroMaxSpeed : PHYSICS.maxSpeed;
  throttleSpeed = clamp(throttleSpeed, PHYSICS.reverseSpeed, cap);

  const steerRate = next.drifting ? PHYSICS.driftSteer : PHYSICS.steerRate;
  const highSpeedEase = 1 - clamp((absSpeed - 22) / 48, 0, 0.24);
  const steerScale = clamp(absSpeed / 8, 0.2, 1) * highSpeedEase;
  next.headingDeg += steer * steerRate * steerScale * dt * Math.sign(throttleSpeed || 1);

  const forward = headingToVec(next.headingDeg);
  const grip = next.drifting ? PHYSICS.driftGrip : PHYSICS.grip;
  const desiredVx = forward.x * throttleSpeed;
  const desiredVy = forward.y * throttleSpeed;
  const blend = 1 - Math.exp(-grip * dt);
  next.vx += (desiredVx - next.vx) * blend;
  next.vy += (desiredVy - next.vy) * blend;
  next.x += next.vx * dt;
  next.y += next.vy * dt;

  const world = resolveWorldCollision(next.x, next.y, next.vx, next.vy, track);
  next.x = world.x;
  next.y = world.y;
  next.vx = world.vx;
  next.vy = world.vy;
  next.wallHit = world.hit;
  next.spark = world.spark;
  if (world.hit) {
    const slideSpeed = Math.hypot(next.vx, next.vy);
    if (slideSpeed > 1.2) {
      const slideHeading = (Math.atan2(next.vx, next.vy) * 180) / Math.PI;
      next.headingDeg = slideHeading;
    }
  }

  for (const t of traffic) {
    const bump = resolveTrafficBump(next.x, next.y, next.vx, next.vy, t.x, t.y);
    next.x = bump.x;
    next.y = bump.y;
    next.vx = bump.vx;
    next.vy = bump.vy;
    if (bump.hit) {
      next.wallHit = true;
      next.spark = next.spark || bump.spark;
    }
  }

  next.speed = Math.hypot(next.vx, next.vy) * Math.sign(throttleSpeed || 1);
  if (Math.abs(next.speed) < 0.15 && controls.throttle === 0 && controls.brake === 0) {
    next.vx *= 0.8;
    next.vy *= 0.8;
    next.speed = 0;
  }
  return next;
}

export function speedKmh(car: CarState): number {
  return Math.hypot(car.vx, car.vy) * 3.6;
}

export function rpmOf(car: CarState): number {
  const kmh = speedKmh(car);
  const gear = kmh < 30 ? 1 : kmh < 55 ? 2 : kmh < 85 ? 3 : kmh < 115 ? 4 : 5;
  const span = [0, 30, 55, 85, 115, 160][gear];
  const prev = [0, 0, 30, 55, 85, 115][gear];
  return clamp((kmh - prev) / Math.max(1, span - prev), 0.12, 1);
}

export function resetCar(track: TrackRuntime, car: CarState): CarState {
  const pose = resetPose(track, car);
  return {
    ...car,
    ...pose,
    speed: 0,
    vx: 0,
    vy: 0,
    drifting: false,
    boosting: false,
    steerCurrent: 0,
    driftCharge: 0,
    spark: false,
    wallHit: false,
  };
}

export function emptyControls(): Controls {
  return { throttle: 0, brake: 0, steer: 0, drift: false, nitro: false };
}

export function refillNitro(car: CarState, amount: number): CarState {
  return { ...car, nitro: clamp(car.nitro + amount, 0, 1) };
}

export type { XY };
