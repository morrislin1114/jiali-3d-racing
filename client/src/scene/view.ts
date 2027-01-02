import * as THREE from "three";
import { cameraWorldPose, type FollowCameraState } from "../game/camera";
import type { CarId } from "../game/cars";
import type { CarState } from "../game/physics";
import type { TrackRuntime } from "../game/track";
import { createFx, type FxHandles } from "./fx";
import { createGuidance, type GuidanceHandles } from "./guidance";
import { tickLandmarks } from "./landmarks";
import { THEMES, type ThemeId } from "./themes";
import { createTraffic, detectOvertake, stepTraffic, syncTrafficMeshes, type TrafficCar } from "./traffic";
import { createVehicle, disposeVehicle, poseVehicle, type VehicleRig } from "./vehicle";
import { createWorld, placeSkyDisc, type WorldHandles } from "./world";

export type ActorPose = {
  id: string;
  carId: CarId;
  x: number;
  y: number;
  headingDeg: number;
  ghost?: boolean;
  boosting?: boolean;
  drifting?: boolean;
  steer?: number;
  speed?: number;
  brake?: boolean;
};

function disposeGuidance(group: THREE.Group) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else if (mat) mat.dispose();
  });
}

export class GameView {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  world: WorldHandles;
  fx: FxHandles;
  guidance: GuidanceHandles | null = null;
  trafficCars: TrafficCar[] = [];
  private sedan: THREE.InstancedMesh;
  private truck: THREE.InstancedMesh;
  private trafficLights: THREE.InstancedMesh;
  private vehicles = new Map<string, VehicleRig>();
  private theme: ThemeId;
  private canvas: HTMLCanvasElement;
  private trackKey = "";

  constructor(host: HTMLElement, theme: ThemeId) {
    this.theme = theme;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = THEMES[theme].exposure;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.style.display = "block";
    this.canvas.style.width = "100%";
    this.canvas.style.height = "100%";
    host.append(this.canvas);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 3200);
    this.world = createWorld(theme);
    this.fx = createFx();
    this.world.scene.add(this.fx.group);
    const traffic = createTraffic(32);
    this.trafficCars = traffic.cars;
    this.sedan = traffic.sedan;
    this.truck = traffic.truck;
    this.trafficLights = traffic.lights;
    this.world.scene.add(this.sedan, this.truck, this.trafficLights);
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  setTheme(theme: ThemeId) {
    this.theme = theme;
    this.world.applyTheme(theme);
    this.renderer.toneMappingExposure = THEMES[theme].exposure;
  }

  setTrack(track: TrackRuntime) {
    const key = `${track.modeId}:${track.nodes.length}:${track.checkpoints.length}`;
    if (this.trackKey === key && this.guidance) return;
    if (this.guidance) {
      this.world.scene.remove(this.guidance.group);
      disposeGuidance(this.guidance.group);
    }
    this.guidance = createGuidance(track);
    this.world.scene.add(this.guidance.group);
    this.trackKey = key;
  }

  resize() {
    const w = this.canvas.parentElement?.clientWidth || window.innerWidth;
    const h = this.canvas.parentElement?.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  syncActors(actors: ActorPose[], dt: number) {
    const seen = new Set<string>();
    for (const a of actors) {
      seen.add(a.id);
      let rig = this.vehicles.get(a.id);
      if (!rig || rig.carId !== a.carId || rig.ghost !== !!a.ghost) {
        if (rig) {
          this.world.scene.remove(rig.group);
          disposeVehicle(rig);
        }
        rig = createVehicle(a.carId, a.ghost);
        this.vehicles.set(a.id, rig);
        this.world.scene.add(rig.group);
      }
      poseVehicle(
        rig,
        a.x,
        a.y,
        a.headingDeg,
        a.steer ?? 0,
        a.speed ?? 0,
        !!a.brake,
        !!a.drifting,
        !!a.boosting,
        this.theme === "night",
        dt,
      );
    }
    for (const [id, rig] of this.vehicles) {
      if (!seen.has(id)) {
        this.world.scene.remove(rig.group);
        disposeVehicle(rig);
        this.vehicles.delete(id);
      }
    }
  }

  stepTraffic(dt: number) {
    stepTraffic(this.trafficCars, dt);
    syncTrafficMeshes(this.trafficCars, this.sedan, this.truck, this.trafficLights);
  }

  checkOvertake(car: CarState) {
    return detectOvertake(this.trafficCars, car.x, car.y, Math.hypot(car.vx, car.vy));
  }

  render(cam: FollowCameraState, now: number, carS: number, nextCp: number, target: { x: number; y: number } | null) {
    const pose = cameraWorldPose(cam);
    this.camera.fov = cam.fov;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(pose.x, pose.y, pose.z);
    this.camera.lookAt(pose.lookX, pose.lookY, pose.lookZ);
    this.world.sun.target.position.set(cam.x, 0, -cam.y);
    this.world.sun.position.set(cam.x + 60, 70, -cam.y + 40);
    this.world.sun.target.updateMatrixWorld();
    placeSkyDisc(this.world.scene, this.camera, this.theme);
    tickLandmarks(this.world.landmarks, now);
    this.guidance?.setCheckpoint(nextCp);
    this.guidance?.tick(now, carS);
    if (target && this.guidance) this.guidance.pointArrow(cam.x, cam.y, cam.headingDeg, target.x, target.y);
    this.renderer.render(this.world.scene, this.camera);
  }

  dispose() {
    for (const rig of this.vehicles.values()) disposeVehicle(rig);
    this.vehicles.clear();
    if (this.guidance) disposeGuidance(this.guidance.group);
    this.renderer.dispose();
  }
}
