import * as THREE from "three";
import { carById, type CarId } from "../game/cars";
import { canvasTexture, makeCanvas } from "./geom";

export type VehicleRig = {
  group: THREE.Group;
  carId: CarId;
  ghost: boolean;
  wheels: THREE.Object3D[];
  frontWheels: THREE.Object3D[];
  tail: THREE.MeshStandardMaterial;
  headlights: THREE.SpotLight[];
  cones: THREE.Mesh[];
  flame: THREE.Mesh;
  pool: THREE.Mesh;
};

function coneTexture(): THREE.CanvasTexture {
  const canvas = makeCanvas(256);
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 200, 8, 128, 128, 120);
  g.addColorStop(0, "rgba(255,245,210,0.95)");
  g.addColorStop(0.45, "rgba(255,230,170,0.35)");
  g.addColorStop(1, "rgba(255,220,140,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = canvasTexture(canvas, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

const CONE_MAP = coneTexture();

export function createVehicle(carId: CarId, ghost = false): VehicleRig {
  const def = carById(carId);
  const group = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({
    color: def.body,
    metalness: 0.38,
    roughness: 0.26,
    clearcoat: 0.9,
    clearcoatRoughness: 0.16,
    transparent: ghost,
    opacity: ghost ? 0.45 : 1,
  });
  const accent = new THREE.MeshPhysicalMaterial({
    color: def.accent,
    metalness: 0.32,
    roughness: 0.3,
    clearcoat: 0.7,
    transparent: ghost,
    opacity: ghost ? 0.45 : 1,
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x182230,
    metalness: 0.85,
    roughness: 0.12,
    transparent: true,
    opacity: ghost ? 0.35 : 0.88,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 4.5), paint);
  body.position.y = 0.46;
  body.castShadow = true;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.22, 1.15), paint);
  nose.position.set(0, 0.4, -1.85);
  nose.rotation.x = 0.12;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.16, 1.2), paint);
  deck.position.set(0, 0.5, 1.7);
  deck.rotation.x = -0.18;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.38, 1.7), glass);
  cabin.position.set(0, 0.86, 0.05);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.42, 0.08), glass);
  windshield.position.set(0, 0.82, -0.82);
  windshield.rotation.x = -0.55;
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.36, 0.08), glass);
  rearGlass.position.set(0, 0.8, 0.92);
  rearGlass.rotation.x = 0.62;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.06, 4.2), accent);
  stripe.position.y = 0.58;
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.07, 0.36), accent);
  spoiler.position.set(0, 0.98, 2.12);
  const spoilerL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.26), accent);
  spoilerL.position.set(-0.82, 0.84, 2.12);
  const spoilerR = spoilerL.clone();
  spoilerR.position.x = 0.82;
  const exhaustL = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.08, 0.28, 10),
    new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.8, roughness: 0.25 }),
  );
  exhaustL.rotation.x = Math.PI / 2;
  exhaustL.position.set(-0.38, 0.28, 2.28);
  const exhaustR = exhaustL.clone();
  exhaustR.position.x = 0.38;
  group.add(body, nose, deck, cabin, windshield, rearGlass, stripe, spoiler, spoilerL, spoilerR, exhaustL, exhaustR);

  const wheels: THREE.Object3D[] = [];
  const frontWheels: THREE.Object3D[] = [];
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.72 });
  const rimMat = new THREE.MeshStandardMaterial({ color: def.rim, metalness: 0.75, roughness: 0.24 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: def.caliper, metalness: 0.4, roughness: 0.35 });
  const positions: Array<[number, number, boolean]> = [
    [-1.02, -1.38, true],
    [1.02, -1.38, true],
    [-1.02, 1.42, false],
    [1.02, 1.42, false],
  ];
  for (const [x, z, front] of positions) {
    const hub = new THREE.Group();
    hub.position.set(x, 0.34, z);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.32, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.34, 12), rimMat);
    rim.rotation.z = Math.PI / 2;
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.22), caliperMat);
    caliper.position.set(x > 0 ? -0.14 : 0.14, 0, 0);
    hub.add(tire, rim, caliper);
    group.add(hub);
    wheels.push(hub);
    if (front) frontWheels.push(hub);
  }

  const tail = new THREE.MeshStandardMaterial({
    color: 0xff2a36,
    emissive: 0xff2a36,
    emissiveIntensity: 1.8,
  });
  const lightBar = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.1, 0.08), tail);
  lightBar.position.set(0, 0.56, 2.26);
  group.add(lightBar);

  const headlights: THREE.SpotLight[] = [];
  const cones: THREE.Mesh[] = [];
  for (const x of [-0.64, 0.64]) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.12, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff1c2, emissiveIntensity: 1.2 }),
    );
    lamp.position.set(x, 0.48, -2.26);
    group.add(lamp);
    const spot = new THREE.SpotLight(0xfff1c8, 0.0, 46, 0.4, 0.42, 1.15);
    spot.position.set(x, 0.5, -2.15);
    spot.target.position.set(x, 0.05, -14);
    group.add(spot, spot.target);
    headlights.push(spot);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(1.7, 11, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfff1c2,
        map: CONE_MAP,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    cone.rotation.x = -Math.PI / 2;
    cone.rotateX(THREE.MathUtils.degToRad(-8));
    cone.position.set(x, 0.32, -7.4);
    group.add(cone);
    cones.push(cone);
  }

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 1.5, 8),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  flame.rotation.x = Math.PI / 2;
  flame.position.set(0, 0.36, 2.85);
  group.add(flame);

  const pool = new THREE.Mesh(
    new THREE.CircleGeometry(4.6, 20),
    new THREE.MeshBasicMaterial({
      color: 0xfff1c2,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.05, -6.2);
  group.add(pool);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.7, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: ghost ? 0.12 : 0.32, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.15, 1.7, 1);
  shadow.position.y = 0.03;
  group.add(shadow);

  return { group, carId, ghost, wheels, frontWheels, tail, headlights, cones, flame, pool };
}

export function poseVehicle(
  rig: VehicleRig,
  x: number,
  y: number,
  headingDeg: number,
  steer: number,
  speed: number,
  braking: boolean,
  drifting: boolean,
  boosting: boolean,
  night: boolean,
  dt: number,
) {
  rig.group.position.set(x, 0, -y);
  rig.group.rotation.y = THREE.MathUtils.degToRad(-headingDeg);
  const spin = speed * dt * 2.6;
  for (const w of rig.wheels) w.children[0].rotation.x += spin;
  for (const w of rig.frontWheels) w.rotation.y = -steer * 0.48;
  const hot = braking || drifting;
  rig.tail.emissive.setHex(0xff2a36);
  rig.tail.emissiveIntensity = hot ? 4.0 : 1.8;
  const beam = night ? 4.4 : 0.4;
  for (const h of rig.headlights) h.intensity = beam;
  for (const c of rig.cones) {
    (c.material as THREE.MeshBasicMaterial).opacity = night ? 0.32 : 0.14;
  }
  (rig.pool.material as THREE.MeshBasicMaterial).opacity = night ? 0.28 : 0.04;
  const flameMat = rig.flame.material as THREE.MeshBasicMaterial;
  flameMat.opacity = boosting ? 0.92 : 0;
  flameMat.color.setHex(boosting ? 0xa855f7 : 0x38bdf8);
  rig.flame.scale.setScalar(boosting ? 1 + Math.random() * 0.25 : 1);
}

export function disposeVehicle(rig: VehicleRig) {
  rig.group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else if (mat) mat.dispose();
  });
}
