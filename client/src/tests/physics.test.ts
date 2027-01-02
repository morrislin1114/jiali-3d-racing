import { describe, expect, it } from "vitest";
import { buildTrack } from "../game/track";
import { createCar, emptyControls, PHYSICS, stepCar } from "../game/physics";

describe("arcade physics, drift, nitro, wall slide", () => {
  const track = buildTrack("freeroam");

  it("accelerates forward and brakes", () => {
    let car = createCar(track);
    const go = { ...emptyControls(), throttle: 1 };
    for (let i = 0; i < 30; i++) car = stepCar(track, car, go, 0.05);
    expect(Math.hypot(car.vx, car.vy)).toBeGreaterThan(8);
    const brake = { ...emptyControls(), brake: 1 };
    const before = Math.hypot(car.vx, car.vy);
    for (let i = 0; i < 10; i++) car = stepCar(track, car, brake, 0.05);
    expect(Math.hypot(car.vx, car.vy)).toBeLessThan(before);
  });

  it("charges nitro while drifting and boosts when nitro is used", () => {
    let car = createCar(track);
    car.speed = 24;
    car.vx = Math.sin((car.headingDeg * Math.PI) / 180) * 24;
    car.vy = Math.cos((car.headingDeg * Math.PI) / 180) * 24;
    car.nitro = 0.1;
    const drift = { ...emptyControls(), throttle: 1, steer: 1, drift: true };
    car = stepCar(track, car, drift, 0.05);
    expect(car.drifting).toBe(true);
    expect(car.nitro).toBeGreaterThan(0.1);

    car = createCar(track);
    car.speed = 20;
    car.vx = Math.sin((car.headingDeg * Math.PI) / 180) * 20;
    car.vy = Math.cos((car.headingDeg * Math.PI) / 180) * 20;
    car.nitro = 0.8;
    const coast = { ...emptyControls(), throttle: 1 };
    const boosted = { ...emptyControls(), throttle: 1, nitro: true };
    const plain = stepCar(track, { ...car }, coast, 0.05);
    const withNitro = stepCar(track, { ...car }, boosted, 0.05);
    expect(withNitro.boosting).toBe(true);
    expect(Math.hypot(withNitro.vx, withNitro.vy)).toBeGreaterThan(Math.hypot(plain.vx, plain.vy));
    expect(withNitro.nitro).toBeLessThan(0.8);
  });

  it("slides along walls instead of sticking", () => {
    let car = createCar(track);
    const go = { ...emptyControls(), throttle: 1, steer: 0.2 };
    const start = { x: car.x, y: car.y };
    for (let i = 0; i < 80; i++) car = stepCar(track, car, go, 0.05);
    expect(Math.hypot(car.x - start.x, car.y - start.y)).toBeGreaterThan(12);
    expect(Math.hypot(car.vx, car.vy)).toBeGreaterThan(4);
  });

  it("caps urban top speed near 120-130 km/h and nitro near 155 km/h", () => {
    expect(PHYSICS.maxSpeed * 3.6).toBeGreaterThanOrEqual(120);
    expect(PHYSICS.maxSpeed * 3.6).toBeLessThanOrEqual(130);
    expect(PHYSICS.nitroMaxSpeed * 3.6).toBeGreaterThan(150);
    expect(PHYSICS.nitroMaxSpeed * 3.6).toBeLessThan(160);
  });
});
