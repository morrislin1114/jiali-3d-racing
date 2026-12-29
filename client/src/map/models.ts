import * as THREE from "three";
import { carById, type CarId } from "../game/cars";

function mat(color: number, extras: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.12, ...extras });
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
  }
  g.userData.carId = carId;
  g.scale.setScalar(3.2);
  return g;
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
  const pillarL = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 4.2, 8), mat(0xf2e6c9));
  const pillarR = pillarL.clone();
  pillarL.position.set(-3.2, 2.2, 6.2);
  pillarR.position.set(3.2, 2.2, 6.2);
  g.add(base, hall, roof1, roof2, pillarL, pillarR);
  return g;
}

export function createSugarWarehouse(): THREE.Group {
  const g = new THREE.Group();
  const brick = mat(0x9c3b2e);
  const body = new THREE.Mesh(new THREE.BoxGeometry(28, 8, 12), brick);
  body.position.y = 4;
  g.add(body);
  for (let i = -2; i <= 2; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 12.2), mat(0x7a2e24));
    tooth.position.set(i * 5.2, 9.1, 0);
    g.add(tooth);
  }
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 14, 10), mat(0x6e2b22));
  chimney.position.set(16, 7, -2);
  g.add(chimney);
  return g;
}

export function createStartArch(): THREE.Group {
  const g = new THREE.Group();
  const postMat = mat(0xf4f1de);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.9, 10, 0.9), postMat);
  const right = left.clone();
  left.position.set(-8, 5, 0);
  right.position.set(8, 5, 0);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(17, 1.0, 1.0), mat(0x1f8a8a));
  beam.position.y = 10;
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(10, 1.6, 0.3),
    mat(0xf2c14e, { emissive: 0x553300, emissiveIntensity: 0.55 }),
  );
  banner.position.y = 8.6;
  g.add(left, right, beam, banner);
  return g;
}

export function createCheckpointPillar(active: boolean): THREE.Group {
  const g = new THREE.Group();
  const color = active ? 0x39ffb0 : 0x4d6b88;
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.38, 6.5, 8),
    mat(color, { emissive: color, emissiveIntensity: active ? 0.85 : 0.15 }),
  );
  pole.position.y = 3.25;
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 10, 10),
    mat(0xffffff, { emissive: color, emissiveIntensity: active ? 1.1 : 0.2 }),
  );
  cap.position.y = 6.7;
  g.add(pole, cap);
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
