import { describe, expect, it } from "vitest";
import { headingToVec } from "../game/geo";
import { buildTrack, closestOnTrack } from "../game/track";
import { createCar, emptyControls, PHYSICS, stepCar } from "../game/physics";

describe("vehicle physics, drift and nitro", () => {
  const track = buildTrack();

  it("accelerates forward and brakes", () => {
    let car = createCar(track);
    const go = { ...emptyControls(), throttle: 1 };
    for (let i = 0; i < 30; i++) car = stepCar(track, car, go, 0.05);
    expect(car.speed).toBeGreaterThan(8);
    const brake = { ...emptyControls(), brake: 1 };
    const before = car.speed;
    for (let i = 0; i < 10; i++) car = stepCar(track, car, brake, 0.05);
    expect(car.speed).toBeLessThan(before);
  });

  it("charges nitro while drifting and boosts when nitro is used", () => {
    let car = createCar(track);
    car.speed = 24;
    car.nitro = 0.1;
    const drift = { ...emptyControls(), throttle: 1, steer: 1, drift: true };
    car = stepCar(track, car, drift, 0.05);
    expect(car.drifting).toBe(true);
    const nitroAfterDrift = car.nitro;
    expect(nitroAfterDrift).toBeGreaterThan(0.1);

    car = createCar(track);
    car.speed = 20;
    car.nitro = 0.8;
    const coast = { ...emptyControls(), throttle: 1 };
    const boosted = { ...emptyControls(), throttle: 1, nitro: true };
    const plain = stepCar(track, { ...car }, coast, 0.05);
    const withNitro = stepCar(track, { ...car }, boosted, 0.05);
    expect(withNitro.boosting).toBe(true);
    expect(withNitro.speed).toBeGreaterThan(plain.speed);
    expect(withNitro.nitro).toBeLessThan(0.8);
  });

  it("ramps steerCurrent gradually instead of snapping to full lock", () => {
    let car = createCar(track);
    car.speed = 16;
    const hold = { ...emptyControls(), throttle: 1, steer: 1 };
    car = stepCar(track, car, hold, 0.05, { autoAlign: false });
    expect(car.steerCurrent).toBeGreaterThan(0.05);
    expect(car.steerCurrent).toBeLessThan(0.55);
    for (let i = 0; i < 24; i++) car = stepCar(track, car, hold, 0.05, { autoAlign: false });
    expect(car.steerCurrent).toBeGreaterThan(0.9);
    const release = { ...emptyControls(), throttle: 1, steer: 0 };
    car = stepCar(track, car, release, 0.05, { autoAlign: false });
    expect(car.steerCurrent).toBeLessThan(0.9);
    expect(car.steerCurrent).toBeGreaterThan(0.4);
  });

  it("retains about 82% speed when scraping the track edge", () => {
    expect(PHYSICS.wallBounce).toBeCloseTo(0.82, 5);
    const car = createCar(track);
    const side = headingToVec(track.start.headingDeg + 90);
    car.x = track.start.x + side.x * 22;
    car.y = track.start.y + side.y * 22;
    car.speed = 22;
    car.headingDeg = track.start.headingDeg;
    const before = stepCar(track, { ...car, x: track.start.x, y: track.start.y }, emptyControls(), 0.05, {
      autoAlign: false,
    });
    const hit = stepCar(track, car, emptyControls(), 0.05, { autoAlign: false });
    expect(closestOnTrack(track, car).distM).toBeGreaterThan(track.widthM / 2);
    expect(hit.speed / before.speed).toBeGreaterThan(0.78);
    expect(hit.speed / before.speed).toBeLessThan(0.86);
  });

  it("gently auto-aligns heading toward the track tangent near edges", () => {
    const base = createCar(track);
    const side = headingToVec(track.start.headingDeg + 90);
    base.x = track.start.x + side.x * 6.2;
    base.y = track.start.y + side.y * 6.2;
    base.speed = 18;
    base.headingDeg = track.start.headingDeg + 28;
    const coast = emptyControls();
    const assisted = stepCar(track, { ...base }, coast, 0.05, { autoAlign: true });
    const raw = stepCar(track, { ...base }, coast, 0.05, { autoAlign: false });
    const target = closestOnTrack(track, base).headingDeg;
    const err = (h: number) => Math.abs((((h - target) % 360) + 540) % 360 - 180);
    expect(err(assisted.headingDeg)).toBeLessThan(err(raw.headingDeg));
  });

  it("caps urban top speed near 120-130 km/h and nitro near 155 km/h", () => {
    expect(PHYSICS.maxSpeed * 3.6).toBeGreaterThanOrEqual(120);
    expect(PHYSICS.maxSpeed * 3.6).toBeLessThanOrEqual(130);
    expect(PHYSICS.nitroMaxSpeed * 3.6).toBeGreaterThan(150);
    expect(PHYSICS.nitroMaxSpeed * 3.6).toBeLessThan(160);
  });
});
