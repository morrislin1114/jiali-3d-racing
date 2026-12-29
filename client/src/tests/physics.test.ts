import { describe, expect, it } from "vitest";
import { buildTrack } from "../game/track";
import { createCar, emptyControls, stepCar } from "../game/physics";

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
});
