import { describe, expect, it } from "vitest";
import { createFollowCamera, FOV_BASE, FOV_NITRO, stepFollowCamera } from "../game/camera";
import { buildTrack } from "../game/track";
import { createCar } from "../game/physics";

describe("follow camera and nitro FOV", () => {
  it("starts at 60 degrees and zooms toward 74 under nitro", () => {
    const track = buildTrack("freeroam");
    const car = createCar(track);
    let cam = createFollowCamera(car);
    expect(cam.fov).toBe(FOV_BASE);
    expect(FOV_BASE).toBe(60);
    expect(FOV_NITRO).toBe(74);
    for (let i = 0; i < 30; i++) cam = stepFollowCamera(cam, car, 0.05, true);
    expect(cam.fov).toBeGreaterThan(70);
  });
});
