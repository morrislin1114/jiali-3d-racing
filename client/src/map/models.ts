import * as THREE from "three";
import { carById, type CarId } from "../game/cars";

function mat(color: number, extras: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.12, fog: false, ...extras });
}

export function createRaceCar(carId: CarId, ghost = false): THREE.Group {
  const def = carById(carId);
  const g = new THREE.Group();
  const opacity = ghost ? 0.38 : 1;
  const transparent = ghost;
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.55, 4.2),
    mat(def.body, { transparent, opacity }),
  );
  body.position.y = 0.55;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.5, 1.8),
    mat(def.cabin, { transparent, opacity }),
  );
  cabin.position.set(0, 1.05, -0.2);
  const nose = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.28, 0.8),
    mat(def.accent, { transparent, opacity }),
  );
  nose.position.set(0, 0.62, 1.7);
  const spoiler = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.08, 0.35),
    mat(def.accent, { transparent, opacity }),
  );
  spoiler.position.set(0, 1.05, -1.9);
  g.add(body, cabin, nose, spoiler);
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.32, 10);
  const wheelMat = mat(0x1a1a1a, { transparent, opacity });
  for (const [x, z] of [
    [-0.95, 1.25],
    [0.95, 1.25],
    [-0.95, -1.3],
    [0.95, -1.3],
  ] as const) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.38, z);
    g.add(w);
  }
  if (!ghost) {
    const glow = new THREE.PointLight(def.accent, 0.0, 12);
    glow.name = "nitroGlow";
    glow.position.set(0, 0.6, -2.1);
    g.add(glow);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 1.15, 8),
      mat(0xff7a18, { emissive: 0xff5500, emissiveIntensity: 1.4, transparent: true, opacity: 0.9 }),
    );
    flame.name = "nitroFlame";
    flame.rotation.x = Math.PI / 2;
    flame.position.set(0, 0.42, -2.55);
    flame.visible = false;
    g.add(flame);
  }
  g.userData.carId = carId;
  g.scale.setScalar(6.4);
  return g;
}

function swallowtail(color: number): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-1.4, 0);
  shape.quadraticCurveTo(-0.4, 1.6, 0, 0.35);
  shape.quadraticCurveTo(0.4, 1.6, 1.4, 0);
  shape.lineTo(1.1, -0.15);
  shape.quadraticCurveTo(0, 0.55, -1.1, -0.15);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.28, bevelEnabled: false });
  const mesh = new THREE.Mesh(geo, mat(color, { roughness: 0.4 }));
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export function createTemple(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(16, 3.2, 12), mat(0x8b2e2e));
  base.position.y = 1.6;
  const hall = new THREE.Mesh(new THREE.BoxGeometry(12, 4.5, 9), mat(0xa33b32));
  hall.position.y = 5.2;
  const roof1 = new THREE.Mesh(new THREE.ConeGeometry(11, 3.2, 4), mat(0xd4a017));
  roof1.position.y = 8.6;
  roof1.rotation.y = Math.PI / 4;
  const roof2 = new THREE.Mesh(new THREE.ConeGeometry(7, 2.6, 4), mat(0xc4922a));
  roof2.position.y = 11.1;
  roof2.rotation.y = Math.PI / 4;
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.28, 0.45), mat(0xe0b84a));
  ridge.position.y = 10.15;
  const tailL = swallowtail(0xd4a017);
  tailL.position.set(-5.4, 9.7, 0);
  tailL.scale.setScalar(1.15);
  const tailR = swallowtail(0xd4a017);
  tailR.position.set(5.4, 9.7, 0);
  tailR.scale.setScalar(1.15);
  const pillarMat = mat(0xb42318, { roughness: 0.42 });
  const pillarL = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 4.4, 10), pillarMat);
  const pillarR = pillarL.clone();
  const pillarL2 = pillarL.clone();
  const pillarR2 = pillarL.clone();
  pillarL.position.set(-3.2, 2.3, 6.2);
  pillarR.position.set(3.2, 2.3, 6.2);
  pillarL2.position.set(-5.1, 2.3, 6.2);
  pillarR2.position.set(5.1, 2.3, 6.2);
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.7, 0.7), mat(0xc9a227));
  archBeam.position.set(0, 4.7, 6.2);
  const archTop = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.45, 0.5), mat(0xd4a017));
  archTop.position.set(0, 5.5, 6.2);
  const gateL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.6, 0.55), pillarMat);
  const gateR = gateL.clone();
  gateL.position.set(-4.4, 1.8, 9.4);
  gateR.position.set(4.4, 1.8, 9.4);
  const gateBeam = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.55, 0.55), mat(0xc9a227));
  gateBeam.position.set(0, 3.7, 9.4);
  const gateRoof = swallowtail(0xc4922a);
  gateRoof.position.set(0, 4.15, 9.4);
  gateRoof.scale.set(2.4, 1, 1.1);
  g.add(
    base,
    hall,
    roof1,
    roof2,
    ridge,
    tailL,
    tailR,
    pillarL,
    pillarR,
    pillarL2,
    pillarR2,
    archBeam,
    archTop,
    gateL,
    gateR,
    gateBeam,
    gateRoof,
  );
  return g;
}

export function createSugarWarehouse(): THREE.Group {
  const g = new THREE.Group();
  const brick = mat(0x9c3b2e);
  const darkBrick = mat(0x7a2e24);
  const body = new THREE.Mesh(new THREE.BoxGeometry(28, 8, 12), brick);
  body.position.y = 4;
  g.add(body);
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(10, 6.2, 9), darkBrick);
  wingL.position.set(-16.5, 3.1, 2);
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(9, 5.4, 8), brick);
  wingR.position.set(15.2, 2.7, 3.2);
  g.add(wingL, wingR);
  for (let i = -2; i <= 2; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 12.2), darkBrick);
    tooth.position.set(i * 5.2, 9.1, 0);
    g.add(tooth);
  }
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.45, 18, 10), mat(0x6e2b22));
  chimney.position.set(16, 9, -2);
  g.add(chimney);
  const railMat = mat(0x4a4038, { metalness: 0.35, roughness: 0.5 });
  const railL = new THREE.Mesh(new THREE.BoxGeometry(22, 0.08, 0.12), railMat);
  const railR = railL.clone();
  railL.position.set(0, 0.12, 9.2);
  railR.position.set(0, 0.12, 9.7);
  g.add(railL, railR);
  for (let i = -4; i <= 4; i++) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.9), mat(0x6b5344));
    tie.position.set(i * 2.2, 0.08, 9.45);
    g.add(tie);
  }
  const loco = new THREE.Group();
  const locoBody = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 1.1), mat(0x3d4a3a));
  locoBody.position.y = 0.85;
  const locoCab = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.9, 1.05), mat(0x2c3328));
  locoCab.position.set(-0.5, 1.7, 0);
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.7, 8), mat(0x222222));
  stack.position.set(0.7, 1.7, 0);
  loco.add(locoBody, locoCab, stack);
  loco.position.set(-4.5, 0, 9.45);
  const wagon = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 1.0), mat(0x8a5a32));
  wagon.position.set(-1.8, 0.7, 9.45);
  g.add(loco, wagon);
  return g;
}

export function createStartArch(): THREE.Group {
  const g = new THREE.Group();
  const glow = mat(0x7af7ff, { emissive: 0x3df0ff, emissiveIntensity: 1.15, roughness: 0.22, metalness: 0.35 });
  const left = new THREE.Mesh(new THREE.BoxGeometry(1.15, 11.2, 1.15), glow);
  const right = left.clone();
  left.position.set(-8.2, 5.6, 0);
  right.position.set(8.2, 5.6, 0);
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(18.2, 1.35, 1.2),
    mat(0x102028, { emissive: 0x1ad4ff, emissiveIntensity: 0.85 }),
  );
  beam.position.y = 11.1;
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(12.4, 2.1, 0.28),
    mat(0xfff4c2, { emissive: 0xffc14a, emissiveIntensity: 1.25 }),
  );
  banner.position.y = 9.15;
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(12.4, 0.28, 0.32),
    mat(0xff2a2a, { emissive: 0xff2a2a, emissiveIntensity: 0.9 }),
  );
  stripe.position.y = 8.05;
  const lampL = new THREE.PointLight(0x7af7ff, 2.2, 28);
  lampL.position.set(-8.2, 10.4, 0);
  const lampR = lampL.clone();
  lampR.position.x = 8.2;
  g.add(left, right, beam, banner, stripe, lampL, lampR);
  return g;
}

export function createCheckpointPillar(active: boolean): THREE.Group {
  const g = new THREE.Group();
  const color = active ? 0x39ffb0 : 0x5ad7ff;
  const pillarMat = mat(color, {
    emissive: color,
    emissiveIntensity: active ? 1.15 : 0.42,
    transparent: true,
    opacity: 0.82,
  });
  const left = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 7.2, 10), pillarMat);
  const right = left.clone();
  left.position.set(-7.4, 3.6, 0);
  right.position.set(7.4, 3.6, 0);
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(15.4, 0.42, 0.42),
    mat(0xffffff, { emissive: color, emissiveIntensity: active ? 1.2 : 0.5, transparent: true, opacity: 0.78 }),
  );
  beam.position.y = 7.15;
  const capL = new THREE.Mesh(
    new THREE.SphereGeometry(0.48, 10, 10),
    mat(0xffffff, { emissive: color, emissiveIntensity: active ? 1.3 : 0.55 }),
  );
  capL.position.set(-7.4, 7.35, 0);
  const capR = capL.clone();
  capR.position.x = 7.4;
  g.add(left, right, beam, capL, capR);
  return g;
}

export function createGuideArrow(): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.6);
  shape.lineTo(1.1, -1.0);
  shape.lineTo(0, -0.4);
  shape.lineTo(-1.1, -1.0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
  const mesh = new THREE.Mesh(
    geo,
    mat(0xffe066, { emissive: 0xaa8800, emissiveIntensity: 0.45 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export function createBarrier(): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.7, 3.2), mat(0xf25f5c));
}

export function createTreePrototype(): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 2.2, 6), mat(0x6b4a2e));
  trunk.position.y = 1.1;
  const crown = new THREE.Mesh(new THREE.SphereGeometry(1.35, 8, 6), mat(0x3f7a3a, { roughness: 0.8 }));
  crown.position.y = 2.7;
  g.add(trunk, crown);
  return g;
}

export function createLampPrototype(): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.4, 6), mat(0x4a5560, { metalness: 0.4 }));
  pole.position.y = 2.7;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.08), mat(0x4a5560));
  arm.position.set(0.45, 5.25, 0);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 8, 8),
    mat(0xfff1c2, { emissive: 0xffe08a, emissiveIntensity: 0.08 }),
  );
  bulb.name = "lampBulb";
  bulb.position.set(0.95, 5.1, 0);
  g.add(pole, arm, bulb);
  return g;
}

export function createPolePrototype(): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 8.2, 6), mat(0x6d6256));
  pole.position.y = 4.1;
  const cross = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.1), mat(0x5a5148));
  cross.position.y = 7.4;
  const cross2 = cross.clone();
  cross2.position.y = 6.7;
  g.add(pole, cross, cross2);
  return g;
}
