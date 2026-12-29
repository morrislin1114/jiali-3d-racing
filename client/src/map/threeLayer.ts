import * as THREE from "three";
import {
  MercatorCoordinate,
  type CustomLayerInterface,
  type CustomRenderMethodInput,
  type Map as MapLibreMap,
} from "maplibre-gl";
import { TRACK } from "../game/trackData";
import { toLocal } from "../game/geo";
import { LIGHTS, type LightPreset } from "./lighting";
import {
  createBarrier,
  createCheckpointPillar,
  createGuideArrow,
  createRaceCar,
  createStartArch,
  createSugarWarehouse,
  createTemple,
} from "./models";
import type { CarId } from "../game/cars";
import type { TrackRuntime } from "../game/track";

function disposeObject(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = mesh.material;
    if (Array.isArray(material)) material.forEach((m) => m.dispose());
    else if (material) material.dispose();
  });
}

export class ThreeRaceLayer {
  readonly layer: CustomLayerInterface;
  private map: MapLibreMap | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private camera = new THREE.Camera();
  private scene = new THREE.Scene();
  private cars = new Map<string, THREE.Group>();
  private pillars: THREE.Group[] = [];
  private lights: THREE.Light[] = [];
  private origin = MercatorCoordinate.fromLngLat(
    [TRACK.origin.lng, TRACK.origin.lat],
    0,
  );
  private ready = false;

  constructor(private track: TrackRuntime) {
    this.layer = {
      id: "jiali-three",
      type: "custom",
      renderingMode: "3d",
      onAdd: (map, gl) => this.onAdd(map, gl),
      render: (_gl, args) => this.render(args as CustomRenderMethodInput),
    };
  }

  private onAdd(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = new THREE.WebGLRenderer({
      canvas: map.getCanvas(),
      context: gl as WebGLRenderingContext,
      antialias: true,
    });
    this.renderer.autoClear = false;
    this.scene.clear();
    this.buildWorld();
    this.applyLight("day");
    this.ready = true;
  }

  private addAt(obj: THREE.Object3D, lng: number, lat: number, headingDeg = 0) {
    const local = toLocal(this.track.origin, { lng, lat });
    obj.position.set(local.x, 0, -local.y);
    obj.rotation.y = (-headingDeg * Math.PI) / 180;
    this.scene.add(obj);
  }

  private buildWorld() {
    const temple = createTemple();
    this.addAt(temple, TRACK.landmarks.temple.lng, TRACK.landmarks.temple.lat, 10);
    const mill = createSugarWarehouse();
    this.addAt(mill, TRACK.landmarks.sugarMill.lng, TRACK.landmarks.sugarMill.lat, -8);
    const arch = createStartArch();
    this.addAt(arch, TRACK.start.lng, TRACK.start.lat, TRACK.start.headingDeg);

    this.pillars = this.track.checkpoints.map((cp, i) => {
      const p = createCheckpointPillar(i === 0);
      this.addAt(p, cp.lng, cp.lat);
      return p;
    });

    for (let i = 4; i < this.track.nodes.length - 2; i += 8) {
      const n = this.track.nodes[i];
      const arrow = createGuideArrow();
      arrow.position.set(n.x, 0.08, -n.y);
      arrow.rotation.z = (-n.headingDeg * Math.PI) / 180;
      this.scene.add(arrow);
      const left = createBarrier();
      const right = createBarrier();
      const rad = (n.headingDeg * Math.PI) / 180;
      const ox = Math.cos(rad) * (this.track.widthM / 2 + 0.6);
      const oy = -Math.sin(rad) * (this.track.widthM / 2 + 0.6);
      left.position.set(n.x + ox, 0.35, -n.y + oy);
      right.position.set(n.x - ox, 0.35, -n.y - oy);
      left.rotation.y = (-n.headingDeg * Math.PI) / 180;
      right.rotation.y = (-n.headingDeg * Math.PI) / 180;
      this.scene.add(left, right);
    }
  }

  applyLight(preset: LightPreset) {
    for (const l of this.lights) this.scene.remove(l);
    this.lights = [];
    const look = LIGHTS[preset];
    const amb = new THREE.AmbientLight(0xffffff, look.ambient);
    const hemi = new THREE.HemisphereLight(look.hemiSky, look.hemiGround, 0.7);
    const sun = new THREE.DirectionalLight(look.sunColor, look.sun);
    sun.position.set(40, 80, 20);
    this.scene.add(amb, hemi, sun);
    this.lights.push(amb, hemi, sun);
    this.scene.fog = new THREE.Fog(look.fog, 80, 420);
    if (this.renderer) this.renderer.toneMappingExposure = look.exposure;
  }

  syncCars(
    poses: Array<{
      id: string;
      carId: CarId;
      x: number;
      y: number;
      headingDeg: number;
      ghost?: boolean;
      boosting?: boolean;
    }>,
  ) {
    const seen = new Set<string>();
    for (const p of poses) {
      seen.add(p.id);
      let mesh = this.cars.get(p.id);
      if (!mesh) {
        mesh = createRaceCar(p.carId, !!p.ghost);
        this.cars.set(p.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.set(p.x, 0, -p.y);
      mesh.rotation.y = (-p.headingDeg * Math.PI) / 180;
      const glow = mesh.getObjectByName("nitroGlow") as THREE.PointLight | undefined;
      if (glow) glow.intensity = p.boosting ? 2.4 : 0;
    }
    for (const [id, mesh] of this.cars) {
      if (!seen.has(id)) {
        this.scene.remove(mesh);
        disposeObject(mesh);
        this.cars.delete(id);
      }
    }
  }

  setActiveCheckpoint(nextId: number) {
    this.pillars.forEach((p, i) => {
      const active = i + 1 === nextId;
      p.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        const material = mesh.material as THREE.MeshStandardMaterial | undefined;
        if (material && "emissiveIntensity" in material) {
          material.emissiveIntensity = active ? 0.95 : 0.18;
        }
      });
    });
  }

  private render(args: CustomRenderMethodInput) {
    if (!this.ready || !this.renderer || !this.map) return;
    const scale = this.origin.meterInMercatorCoordinateUnits();
    const rotationX = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    const m = new THREE.Matrix4().fromArray(Array.from(args.defaultProjectionData.mainMatrix as ArrayLike<number>));
    const l = new THREE.Matrix4()
      .makeTranslation(this.origin.x, this.origin.y, this.origin.z)
      .scale(new THREE.Vector3(scale, -scale, scale))
      .multiply(rotationX);
    this.camera.projectionMatrix = m.multiply(l);
    this.renderer.resetState();
    this.renderer.render(this.scene, this.camera);
    this.map.triggerRepaint();
  }
}
