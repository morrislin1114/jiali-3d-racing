import * as THREE from "three";
import { carById, type CarId } from "../game/cars";

export type VehicleRig = {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheels: THREE.Object3D[];
  tail: THREE.MeshStandardMaterial;
  headlights: THREE.SpotLight[];
  cones: THREE.Mesh[];
  flame: THREE.Mesh;
};

export function createVehicle(carId: CarId, ghost = false): VehicleRig {
  const def = carById(carId);
  const group = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({
    color: def.body,
    metalness: 0.35,
    roughness: 0.28,
    clearcoat: 0.9,
    clearcoatRoughness: 0.18,
    transparent: ghost,
    opacity: ghost ? 0.45 : 1,
  });
  const accent = new THREE.MeshPhysicalMaterial({
    color: def.accent,
    metalness: 0.3,
    roughness: 0.32,
    clearcoat: 0.7,
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: def.cabin,
    metalness: 0.2,
    roughness: 0.08,
    transparent: true,
    opacity: 0.82,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.52, 4.4), paint);
  body.position.y = 0.48;
  body.castShadow = true;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.28, 1.1), paint);
  nose.position.set(0, 0.42, 1.85);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.5, 1.9), glass);
  cabin.position.set(0, 0.92, -0.15);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.08, 4.1), accent);
  stripe.position.y = 0.62;
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.38), accent);
  spoiler.position.set(0, 0.92, -2.05);
  const spoilerL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.28), accent);
  spoilerL.position.set(-0.8, 0.78, -2.05);
  const spoilerR = spoilerL.clone();
  spoilerR.position.x = 0.8;
  group.add(body, nose, cabin, stripe, spoiler, spoilerL, spoilerR);

  const wheels: THREE.Object3D[] = [];
  const frontWheels: THREE.Object3D[] = [];
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 });
  const rimMat = new THREE.MeshStandardMaterial({ color: def.rim, metalness: 0.7, roughness: 0.28 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: def.caliper, metalness: 0.4, roughness: 0.35 });
  const positions: Array<[number, number, boolean]> = [
    [-0.92, 1.35, true],
    [0.92, 1.35, true],
    [-0.92, -1.4, false],
    [0.92, -1.4, false],
  ];
  for (const [x, z, front] of positions) {
    const hub = new THREE.Group();
    hub.position.set(x, 0.34, z);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.28, 14), tireMat);
    tire.rotation.z = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 10), rimMat);
    rim.rotation.z = Math.PI / 2;
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.22), caliperMat);
    caliper.position.set(x > 0 ? -0.12 : 0.12, 0, 0);
    hub.add(tire, rim, caliper);
    group.add(hub);
    wheels.push(hub);
    if (front) frontWheels.push(hub);
  }

  const tail = new THREE.MeshStandardMaterial({
    color: 0xb81d24,
    emissive: 0xb81d24,
    emissiveIntensity: 0.7,
  });
  const lightBar = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 0.08), tail);
  lightBar.position.set(0, 0.58, -2.22);
  group.add(lightBar);

  const headlights: THREE.SpotLight[] = [];
  const cones: THREE.Mesh[] = [];
  for (const x of [-0.62, 0.62]) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.12, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff1c2, emissiveIntensity: 1.1 }),
    );
    lamp.position.set(x, 0.5, 2.22);
    group.add(lamp);
    const spot = new THREE.SpotLight(0xfff1c8, 0.0, 42, 0.42, 0.45, 1.2);
    spot.position.set(x, 0.5, 2.1);
    spot.target.position.set(x, 0.1, 12);
    group.add(spot, spot.target);
    headlights.push(spot);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(1.6, 10, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfff1c2,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    cone.rotation.x = Math.PI / 2;
    cone.position.set(x, 0.35, 7.1);
    group.add(cone);
    cones.push(cone);
  }

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 1.4, 8),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  flame.rotation.x = -Math.PI / 2;
  flame.position.set(0, 0.38, -2.7);
  group.add(flame);

  return { group, wheels, frontWheels, tail, headlights, cones, flame };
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
  const spin = speed * dt * 2.4;
  for (const w of rig.wheels) w.children[0].rotation.x += spin;
  for (const w of rig.frontWheels) w.rotation.y = steer * 0.45;
  const hot = braking || drifting;
  rig.tail.emissive.setHex(hot ? 0xff2430 : 0xb81d24);
  rig.tail.emissiveIntensity = hot ? 2.2 : 0.7;
  const beam = night ? 4.2 : 0.35;
  for (const h of rig.headlights) h.intensity = beam;
  for (const c of rig.cones) {
    (c.material as THREE.MeshBasicMaterial).opacity = night ? 0.16 : 0.03;
  }
  const flameMat = rig.flame.material as THREE.MeshBasicMaterial;
  flameMat.opacity = boosting ? 0.9 : 0;
  flameMat.color.setHex(boosting ? 0xa855f7 : 0x38bdf8);
  rig.flame.scale.setScalar(boosting ? 1 + Math.random() * 0.25 : 1);
}
