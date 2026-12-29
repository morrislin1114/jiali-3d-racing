import * as THREE from "three";
import { TRACK } from "../game/trackData";
import { dist } from "../game/geo";
import type { TrackNode, TrackRuntime } from "../game/track";
import { createFacadeCanvas, facadeTextureCount } from "./facades";
import { createLampPrototype, createPolePrototype, createTreePrototype } from "./models";
import { configureCanvasTexture } from "./webglSafe";

function mat(color: number, extras: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.7,
    metalness: 0.08,
    side: THREE.DoubleSide,
    fog: false,
    ...extras,
  });
}

function headingRad(node: TrackNode): number {
  return (node.headingDeg * Math.PI) / 180;
}

function lateral(node: TrackNode, meters: number): { x: number; y: number } {
  const r = headingRad(node);
  return { x: node.x + Math.cos(r) * meters, y: node.y - Math.sin(r) * meters };
}

function nearLandmark(node: TrackNode, track: TrackRuntime, radius: number): boolean {
  const origin = track.origin;
  const toLocal = (lng: number, lat: number) => ({
    x: (lng - origin.lng) * 111320 * Math.cos((origin.lat * Math.PI) / 180),
    y: (lat - origin.lat) * 111320,
  });
  const a = toLocal(TRACK.landmarks.temple.lng, TRACK.landmarks.temple.lat);
  const b = toLocal(TRACK.landmarks.sugarMill.lng, TRACK.landmarks.sugarMill.lat);
  return dist(node, a) < radius || dist(node, b) < radius;
}

function addRibbon(
  scene: THREE.Scene,
  track: TrackRuntime,
  halfWidth: number,
  y: number,
  material: THREE.Material,
) {
  const positions: number[] = [];
  const indices: number[] = [];
  const nodes = track.nodes;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const left = lateral(n, halfWidth);
    const right = lateral(n, -halfWidth);
    positions.push(left.x, y, -left.y, right.x, y, -right.y);
    if (i < nodes.length - 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = false;
  scene.add(mesh);
}

function addDashedLane(scene: THREE.Scene, track: TrackRuntime, offset: number) {
  const geo = new THREE.BoxGeometry(0.18, 0.03, 2.4);
  const material = mat(0xf2f2ee, { roughness: 0.45 });
  const nodes = track.nodes;
  let acc = 0;
  for (let i = 1; i < nodes.length; i++) {
    acc += dist(nodes[i - 1], nodes[i]);
    if (acc < 7.5) continue;
    acc = 0;
    const n = nodes[i];
    const p = lateral(n, offset);
    const dash = new THREE.Mesh(geo, material);
      dash.position.set(p.x, 0.15, -p.y);
    dash.rotation.y = (-n.headingDeg * Math.PI) / 180;
    scene.add(dash);
  }
}

function addCenterLines(scene: THREE.Scene, track: TrackRuntime) {
  addRibbon(scene, track, 0.16, 0.145, mat(0xe0b000, { roughness: 0.4 }));
  const left = track.nodes.map((n) => lateral(n, 0.28));
  const right = track.nodes.map((n) => lateral(n, -0.28));
  const make = (pts: Array<{ x: number; y: number }>) => {
    const positions: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const n = track.nodes[i];
      const a = lateral({ ...n, x: pts[i].x, y: pts[i].y }, 0.07);
      const b = lateral({ ...n, x: pts[i].x, y: pts[i].y }, -0.07);
      positions.push(a.x, 0.14, -a.y, b.x, 0.14, -b.y);
      if (i < pts.length - 1) {
        const k = i * 2;
        indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    scene.add(new THREE.Mesh(geo, mat(0xf0c400, { roughness: 0.4 })));
  };
  make(left);
  make(right);
}

function addCrosswalks(scene: THREE.Scene, track: TrackRuntime) {
  const stripe = new THREE.BoxGeometry(track.widthM * 0.72, 0.03, 0.42);
  const white = mat(0xf4f4f0, { roughness: 0.4 });
  for (let i = 6; i < track.nodes.length - 6; i += 1) {
    const prev = track.nodes[i - 3];
    const next = track.nodes[i + 3];
    const turn = Math.abs((((next.headingDeg - prev.headingDeg) % 360) + 540) % 360 - 180);
    if (turn < 28) continue;
    if (i % 11 !== 0) continue;
    const n = track.nodes[i];
    for (let s = -3; s <= 3; s++) {
      const mesh = new THREE.Mesh(stripe, white);
      const along = headingRad(n);
      mesh.position.set(n.x + Math.sin(along) * s * 0.7, 0.15, -(n.y + Math.cos(along) * s * 0.7));
      mesh.rotation.y = (-n.headingDeg * Math.PI) / 180;
      scene.add(mesh);
    }
    i += 10;
  }
}

function addCurbs(scene: THREE.Scene, track: TrackRuntime) {
  const geo = new THREE.BoxGeometry(0.38, 0.16, 2.1);
  const red = mat(0xc0392b);
  const white = mat(0xf3f0ea);
  const half = track.widthM / 2 + 0.15;
  for (let i = 2; i < track.nodes.length - 2; i += 2) {
    const prev = track.nodes[Math.max(0, i - 2)];
    const next = track.nodes[Math.min(track.nodes.length - 1, i + 2)];
    const turn = Math.abs((((next.headingDeg - prev.headingDeg) % 360) + 540) % 360 - 180);
    if (turn < 16 && i % 6 !== 0) continue;
    const n = track.nodes[i];
    for (const side of [half, -half]) {
      const p = lateral(n, side);
      const curb = new THREE.Mesh(geo, i % 4 === 0 ? red : white);
      curb.position.set(p.x, 0.1, -p.y);
      curb.rotation.y = (-n.headingDeg * Math.PI) / 180;
      scene.add(curb);
    }
  }
}

function bakePrototype(group: THREE.Group): { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] }[] {
  group.updateMatrixWorld(true);
  const parts: { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] }[] = [];
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    parts.push({ geometry: geo, material: mesh.material });
  });
  return parts;
}

function instancePrototypes(
  scene: THREE.Scene,
  prototype: THREE.Group,
  placements: Array<{ x: number; y: number; headingDeg: number; scale?: number }>,
): THREE.InstancedMesh[] {
  const parts = bakePrototype(prototype);
  const meshes: THREE.InstancedMesh[] = [];
  const dummy = new THREE.Object3D();
  for (const part of parts) {
    const inst = new THREE.InstancedMesh(part.geometry, part.material, placements.length);
    inst.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    placements.forEach((p, i) => {
      dummy.position.set(p.x, 0, -p.y);
      dummy.rotation.set(0, (-p.headingDeg * Math.PI) / 180, 0);
      dummy.scale.setScalar(p.scale ?? 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    scene.add(inst);
    meshes.push(inst);
  }
  return meshes;
}

export type StreetscapeHandle = {
  lampMeshes: THREE.InstancedMesh[];
  applyLampGlow: (intensity: number) => void;
};

export function buildStreetscape(scene: THREE.Scene, track: TrackRuntime): StreetscapeHandle {
  addRibbon(scene, track, track.widthM / 2 + 0.55, 0.12, mat(0x2c3036, { roughness: 0.94 }));
  addCenterLines(scene, track);
  addDashedLane(scene, track, track.widthM * 0.25);
  addDashedLane(scene, track, -track.widthM * 0.25);
  addCrosswalks(scene, track);
  addCurbs(scene, track);

  const trees: Array<{ x: number; y: number; headingDeg: number; scale?: number }> = [];
  const lamps: Array<{ x: number; y: number; headingDeg: number; scale?: number }> = [];
  const poles: Array<{ x: number; y: number; headingDeg: number; scale?: number }> = [];
  const textures = Array.from({ length: facadeTextureCount() }, (_, i) => {
    const tex = configureCanvasTexture(
      new THREE.CanvasTexture(createFacadeCanvas(i, i % 2 === 0 ? "arcade" : "townhouse")),
    );
    tex.anisotropy = 4;
    return tex;
  });

  let treeAcc = 0;
  let lampAcc = 0;
  let poleAcc = 0;
  let bldAcc = 0;
  for (let i = 1; i < track.nodes.length; i++) {
    const step = dist(track.nodes[i - 1], track.nodes[i]);
    treeAcc += step;
    lampAcc += step;
    poleAcc += step;
    bldAcc += step;
    const n = track.nodes[i];
    if (nearLandmark(n, track, 36)) continue;

    if (treeAcc >= 16) {
      treeAcc = 0;
      for (const side of [track.widthM / 2 + 3.4, -(track.widthM / 2 + 3.4)]) {
        const p = lateral(n, side);
        trees.push({ x: p.x, y: p.y, headingDeg: n.headingDeg, scale: 0.9 + ((i * 13) % 5) * 0.06 });
      }
    }
    if (lampAcc >= 28) {
      lampAcc = 0;
      const side = i % 56 < 28 ? track.widthM / 2 + 2.2 : -(track.widthM / 2 + 2.2);
      const p = lateral(n, side);
      lamps.push({ x: p.x, y: p.y, headingDeg: n.headingDeg + (side > 0 ? 0 : 180) });
    }
    if (poleAcc >= 36) {
      poleAcc = 0;
      const p = lateral(n, -(track.widthM / 2 + 4.6));
      poles.push({ x: p.x, y: p.y, headingDeg: n.headingDeg });
    }
    if (bldAcc >= 22) {
      bldAcc = 0;
      for (const side of [1, -1]) {
        if ((i + side) % 3 === 0) continue;
        const depth = 8 + ((i * 7) % 5);
        const width = 7 + ((i * 3) % 4);
        const height = 9 + ((i * 5) % 7);
        const offset = track.widthM / 2 + 8.5 + depth / 2;
        const p = lateral(n, side * offset);
        const canvasTex = textures[i % textures.length];
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(width, height, depth),
          new THREE.MeshStandardMaterial({ map: canvasTex, roughness: 0.78, metalness: 0.04, fog: false }),
        );
        body.position.set(p.x, height / 2, -p.y);
        body.rotation.y = (-n.headingDeg * Math.PI) / 180;
        scene.add(body);
        const tank = new THREE.Mesh(
          new THREE.CylinderGeometry(0.7, 0.7, 1.3, 10),
          mat(0xc5ced6, { metalness: 0.55, roughness: 0.28 }),
        );
        tank.position.set(p.x + side * 1.2, height + 0.7, -p.y);
        scene.add(tank);
      }
    }
  }

  instancePrototypes(scene, createTreePrototype(), trees);
  const lampMeshes = instancePrototypes(scene, createLampPrototype(), lamps);
  instancePrototypes(scene, createPolePrototype(), poles);

  return {
    lampMeshes,
    applyLampGlow(intensity: number) {
      for (const mesh of lampMeshes) {
        const material = mesh.material as THREE.MeshStandardMaterial;
        if (material && "emissiveIntensity" in material) {
          material.emissiveIntensity = intensity;
        }
      }
    },
  };
}
