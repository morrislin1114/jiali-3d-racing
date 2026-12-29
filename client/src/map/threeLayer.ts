import * as THREE from "three";
import {
  MercatorCoordinate,
  type CustomLayerInterface,
  type CustomRenderMethodInput,
  type Map as MapLibreMap,
} from "maplibre-gl";
import { TRACK } from "../game/trackData";
import { headingToVec, toLocal } from "../game/geo";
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
import { buildStreetscape, type StreetscapeHandle } from "./streetscape";
import type { CarId } from "../game/cars";
import type { TrackRuntime } from "../game/track";

function paintSkyDome(scene: THREE.Scene, sky: string, horizon: string, fog: string) {
  const dome = scene.getObjectByName("skyDome") as THREE.Mesh | undefined;
  const material = dome?.material as THREE.MeshBasicMaterial | undefined;
  const map = material?.map as THREE.CanvasTexture | undefined;
  const canvas = map?.image as HTMLCanvasElement | undefined;
  const ctx = canvas?.getContext("2d");
  if (!ctx || !map || !canvas) return;
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, sky);
  g.addColorStop(0.55, horizon);
  g.addColorStop(1, fog);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  map.needsUpdate = true;
}

function createSkyDome(): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 256;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(2600, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  mesh.name = "skyDome";
  mesh.frustumCulled = false;
  return mesh;
}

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
  private street: StreetscapeHandle | null = null;
  private smoke: THREE.Points | null = null;
  private smokeLife: Float32Array = new Float32Array(48);
  private skids: THREE.Mesh[] = [];
  private skidIndex = 0;
  private lastSkid = { x: 0, y: 0 };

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
    this.scene.add(createSkyDome());
    this.street = buildStreetscape(this.scene, this.track);
    const temple = createTemple();
    this.addAt(temple, TRACK.landmarks.temple.lng, TRACK.landmarks.temple.lat, 10);
    const mill = createSugarWarehouse();
    this.addAt(mill, TRACK.landmarks.sugarMill.lng, TRACK.landmarks.sugarMill.lat, -8);
    const arch = createStartArch();
    this.addAt(arch, TRACK.start.lng, TRACK.start.lat, TRACK.start.headingDeg);
    const back = headingToVec(TRACK.start.headingDeg);
    arch.position.x -= back.x * 14;
    arch.position.z += back.y * 14;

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

    const smokeGeo = new THREE.BufferGeometry();
    const smokePos = new Float32Array(48 * 3);
    smokeGeo.setAttribute("position", new THREE.BufferAttribute(smokePos, 3));
    this.smoke = new THREE.Points(
      smokeGeo,
      new THREE.PointsMaterial({
        color: 0xd8d8d8,
        size: 1.6,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    );
    this.scene.add(this.smoke);

    const skidMat = new THREE.MeshBasicMaterial({ color: 0x1a1a1a, transparent: true, opacity: 0.38 });
    for (let i = 0; i < 64; i++) {
      const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 1.4), skidMat);
      mark.rotation.x = -Math.PI / 2;
      mark.visible = false;
      this.skids.push(mark);
      this.scene.add(mark);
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
    this.scene.fog = new THREE.Fog(look.fog, 70, 380);
    if (this.renderer) this.renderer.toneMappingExposure = look.exposure;
    this.street?.applyLampGlow(look.lampGlow);
    paintSkyDome(this.scene, look.sky, look.horizon, look.fogCss);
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
      drifting?: boolean;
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
      const flame = mesh.getObjectByName("nitroFlame");
      if (flame) flame.visible = !!p.boosting;
      if (p.id === "me") this.updateFx(p);
    }
    for (const [id, mesh] of this.cars) {
      if (!seen.has(id)) {
        this.scene.remove(mesh);
        disposeObject(mesh);
        this.cars.delete(id);
      }
    }
  }

  private updateFx(p: { x: number; y: number; headingDeg: number; drifting?: boolean }) {
    if (this.smoke) {
      const attr = this.smoke.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < this.smokeLife.length; i++) {
        this.smokeLife[i] = Math.max(0, this.smokeLife[i] - 0.035);
        const ix = i * 3;
        attr.array[ix + 1] = (attr.array[ix + 1] as number) + 0.04;
        if (this.smokeLife[i] <= 0) attr.array[ix + 1] = -20;
      }
      if (p.drifting) {
        const slot = this.smokeLife.findIndex((v) => v <= 0);
        if (slot >= 0) {
          this.smokeLife[slot] = 1;
          attr.array[slot * 3] = p.x + (Math.random() - 0.5) * 1.4;
          attr.array[slot * 3 + 1] = 0.3;
          attr.array[slot * 3 + 2] = -p.y + (Math.random() - 0.5) * 1.4;
        }
      }
      attr.needsUpdate = true;
    }
    if (p.drifting) {
      const moved = Math.hypot(p.x - this.lastSkid.x, p.y - this.lastSkid.y);
      if (moved > 1.1) {
        const mark = this.skids[this.skidIndex % this.skids.length];
        mark.visible = true;
        mark.position.set(p.x, 0.05, -p.y);
        mark.rotation.z = (-p.headingDeg * Math.PI) / 180;
        this.skidIndex += 1;
        this.lastSkid = { x: p.x, y: p.y };
      }
    }
  }

  clearRaceFx() {
    for (const mark of this.skids) mark.visible = false;
    this.skidIndex = 0;
    this.lastSkid = { x: 0, y: 0 };
    this.smokeLife.fill(0);
    if (this.smoke) {
      const attr = this.smoke.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < this.smokeLife.length; i++) attr.array[i * 3 + 1] = -20;
      attr.needsUpdate = true;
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
