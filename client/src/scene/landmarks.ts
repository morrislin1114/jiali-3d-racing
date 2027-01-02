import * as THREE from "three";
import { LANDMARK_COLORS } from "./themes";
import { LANDMARKS } from "../world/osm";
import { xz } from "./geom";

function mat(color: string, extras: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.08, ...extras });
}

export function createLandmarks(night: boolean): THREE.Group {
  const root = new THREE.Group();
  root.add(createRoundabout(night));
  root.add(createTemple());
  root.add(createSugarPark());
  root.add(createMedical());
  return root;
}

function createRoundabout(night: boolean): THREE.Group {
  const g = new THREE.Group();
  const p = xz(LANDMARKS.roundabout.x, LANDMARKS.roundabout.y);
  g.position.copy(p);
  const curb = new THREE.Mesh(new THREE.TorusGeometry(16.5, 0.55, 10, 48), mat(LANDMARK_COLORS.roundaboutCurb));
  curb.rotation.x = Math.PI / 2;
  curb.position.y = 0.35;
  const glow = new THREE.Mesh(
    new THREE.TorusGeometry(15.4, 0.18, 8, 48),
    new THREE.MeshStandardMaterial({
      color: LANDMARK_COLORS.roundaboutGlow,
      emissive: LANDMARK_COLORS.roundaboutGlow,
      emissiveIntensity: night ? 1.4 : 0.55,
    }),
  );
  glow.rotation.x = Math.PI / 2;
  glow.position.y = 0.42;
  const green = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 12.2, 0.35, 32), mat(LANDMARK_COLORS.roundaboutGreen));
  green.position.y = 0.22;
  const fountain = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.2, 1.1, 24), mat(LANDMARK_COLORS.fountain));
  fountain.position.y = 0.85;
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 0.7, 20), mat(LANDMARK_COLORS.fountain));
  bowl.position.y = 1.7;
  g.add(curb, glow, green, fountain, bowl);

  const drops = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.12, 6, 6),
    new THREE.MeshStandardMaterial({
      color: night ? LANDMARK_COLORS.waterNight : LANDMARK_COLORS.waterJet,
      emissive: night ? LANDMARK_COLORS.waterNight : LANDMARK_COLORS.waterJet,
      emissiveIntensity: night ? 1.1 : 0.35,
      transparent: true,
      opacity: 0.85,
    }),
    48,
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 0.6, 2.2 + (i % 8) * 0.28, Math.sin(a) * 0.6);
    dummy.updateMatrix();
    drops.setMatrixAt(i, dummy.matrix);
  }
  drops.userData.fountain = true;
  g.add(drops);
  return g;
}

function createTemple(): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(xz(LANDMARKS.temple.x, LANDMARKS.temple.y));
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(22, 1.1, 16), mat(LANDMARK_COLORS.templePlinth));
  plinth.position.y = 0.55;
  g.add(plinth);
  const pillarMat = mat(LANDMARK_COLORS.templePillar, { roughness: 0.45 });
  for (const [x, z] of [
    [-8, -5],
    [8, -5],
    [-8, 5],
    [8, 5],
    [-3, -5],
    [3, -5],
  ] as Array<[number, number]>) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 6.2, 12), pillarMat);
    pillar.position.set(x, 4.1, z);
    g.add(pillar);
  }
  const hall = new THREE.Mesh(new THREE.BoxGeometry(18, 4.4, 12), mat("#8E2A24"));
  hall.position.y = 3.3;
  g.add(hall);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(14.5, 3.4, 4), mat(LANDMARK_COLORS.templeRoof));
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 7.3;
  roof.scale.set(1.15, 1, 0.92);
  g.add(roof);
  const eave = new THREE.Mesh(new THREE.ConeGeometry(15.6, 1.1, 4), mat(LANDMARK_COLORS.templeRoof));
  eave.rotation.y = Math.PI / 4;
  eave.position.y = 5.7;
  eave.scale.set(1.2, 1, 0.96);
  g.add(eave);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(10, 0.35, 0.45), mat(LANDMARK_COLORS.templeGold, { metalness: 0.4 }));
  ridge.position.y = 9.05;
  g.add(ridge);
  const accent = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.28, 0.5), mat(LANDMARK_COLORS.templeCeladon));
  accent.position.set(0, 8.7, 0);
  g.add(accent);
  const lanternMat = new THREE.MeshStandardMaterial({
    color: LANDMARK_COLORS.lantern,
    emissive: LANDMARK_COLORS.lantern,
    emissiveIntensity: 1.2,
  });
  for (const x of [-6, -2, 2, 6]) {
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 10), lanternMat);
    lantern.position.set(x, 5.35, 6.3);
    g.add(lantern);
  }
  return g;
}

function createSugarPark(): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(xz(LANDMARKS.sugar.x, LANDMARKS.sugar.y));
  for (let i = 0; i < 4; i++) {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(16, 6.2, 9),
      mat(i % 2 ? LANDMARK_COLORS.brickB : LANDMARK_COLORS.brickA),
    );
    body.position.set((i - 1.5) * 18, 3.2, 0);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(10.4, 2.6, 4), mat(LANDMARK_COLORS.tileRoof));
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.15, 1, 0.72);
    roof.position.set((i - 1.5) * 18, 7.4, 0);
    g.add(body, roof);
    for (const wx of [-4, 0, 4]) {
      const win = new THREE.Mesh(new THREE.CircleGeometry(0.85, 12), mat(LANDMARK_COLORS.archedWindow));
      win.position.set((i - 1.5) * 18 + wx, 3.4, 4.55);
      g.add(win);
    }
  }
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.1, 22, 16), mat(LANDMARK_COLORS.brickA));
  stack.position.set(38, 11, -8);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 1.4, 16), mat(LANDMARK_COLORS.stackBand));
  band.position.set(38, 21.2, -8);
  g.add(stack, band);
  const steam = new THREE.Mesh(
    new THREE.SphereGeometry(1.6, 10, 10),
    new THREE.MeshStandardMaterial({ color: "#f4f7fb", transparent: true, opacity: 0.35 }),
  );
  steam.position.set(38, 23.4, -8);
  steam.userData.steam = true;
  g.add(steam);
  const loco = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.1, 2.1), mat(LANDMARK_COLORS.loco));
  loco.position.set(-28, 1.3, 12);
  g.add(loco);
  for (let i = 0; i < 3; i++) {
    const car = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 1.9), mat(LANDMARK_COLORS.carriage));
    car.position.set(-33.2 - i * 3.5, 1.15, 12);
    g.add(car);
  }
  return g;
}

function createMedical(): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(xz(LANDMARKS.medical.x, LANDMARKS.medical.y));
  const a = new THREE.Mesh(new THREE.BoxGeometry(28, 16, 16), mat(LANDMARK_COLORS.medicalWhite, { roughness: 0.5 }));
  a.position.y = 8;
  const b = new THREE.Mesh(new THREE.BoxGeometry(18, 22, 14), mat(LANDMARK_COLORS.medicalWhite, { roughness: 0.48 }));
  b.position.set(16, 11, -4);
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(27.2, 10, 0.3),
    mat(LANDMARK_COLORS.medicalGlass, { metalness: 0.35, roughness: 0.18 }),
  );
  glass.position.set(0, 8, 8.1);
  g.add(a, b, glass);
  for (let i = 0; i < 6; i++) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(26, 0.18, 0.4), mat(LANDMARK_COLORS.medicalLouver));
    louver.position.set(0, 4 + i * 1.6, 8.25);
    g.add(louver);
  }
  return g;
}

export function tickLandmarks(root: THREE.Group, t: number) {
  root.traverse((obj) => {
    if (obj.userData.steam) {
      obj.position.y = 23.4 + Math.sin(t * 0.0014) * 0.35;
      obj.scale.setScalar(1 + Math.sin(t * 0.002) * 0.08);
    }
    if (obj instanceof THREE.InstancedMesh && obj.userData.fountain) {
      const dummy = new THREE.Object3D();
      for (let i = 0; i < obj.count; i++) {
        const a = (i / obj.count) * Math.PI * 2 + t * 0.001;
        const h = 2.1 + ((i + t * 0.02) % 8) * 0.28;
        dummy.position.set(Math.cos(a) * 0.55, h, Math.sin(a) * 0.55);
        dummy.updateMatrix();
        obj.setMatrixAt(i, dummy.matrix);
      }
      obj.instanceMatrix.needsUpdate = true;
    }
  });
}
