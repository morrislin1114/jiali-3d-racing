import * as THREE from "three";
import type { TrackRuntime } from "../game/track";
import { curvatureColor, upcomingCurvature } from "../game/turnGuidance";
import { headingToVec } from "../game/geo";

export type GuidanceHandles = {
  group: THREE.Group;
  setCheckpoint: (id: number) => void;
  tick: (t: number, carS: number) => void;
  arrow: THREE.Group;
  pointArrow: (fromX: number, fromY: number, headingDeg: number, toX: number, toY: number) => void;
};

function wallRibbon(track: TrackRuntime, side: 1 | -1): THREE.Mesh {
  const half = track.widthM / 2 + 0.7;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < track.nodes.length; i++) {
    const n = track.nodes[i];
    const t = headingToVec(n.headingDeg);
    const nx = -t.y * side;
    const ny = t.x * side;
    const x = n.x + nx * half;
    const y = n.y + ny * half;
    positions.push(x, 0.05, -y, x, 1.35, -y);
    if (i > 0) {
      const a = (i - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      color: 0x4de2ff,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
}

export function createGuidance(track: TrackRuntime): GuidanceHandles {
  const group = new THREE.Group();
  if (track.kind === "circuit" && track.nodes.length > 2) {
    group.add(wallRibbon(track, 1), wallRibbon(track, -1));
    for (let i = 0; i < track.nodes.length; i += 3) {
      const n = track.nodes[i];
      const band = upcomingCurvature(track, n.s, 36);
      const chev = new THREE.Mesh(
        new THREE.ConeGeometry(0.55, 1.3, 3),
        new THREE.MeshBasicMaterial({ color: curvatureColor(band) }),
      );
      chev.rotation.x = Math.PI / 2;
      chev.rotation.z = THREE.MathUtils.degToRad(-n.headingDeg);
      chev.position.set(n.x, 0.12, -n.y);
      chev.userData.flow = i;
      group.add(chev);
    }
  }

  const arches: THREE.Mesh[] = [];
  for (const cp of track.checkpoints) {
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(6.4, 0.28, 8, 20, Math.PI),
      new THREE.MeshStandardMaterial({
        color: 0x7cf0ff,
        emissive: 0x39d0ff,
        emissiveIntensity: 1.1,
      }),
    );
    arch.position.set(cp.x, 0.2, -cp.y);
    arch.userData.cp = cp.id;
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.9, 28, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x7cf0ff,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    pillar.position.set(cp.x, 14, -cp.y);
    pillar.userData.cp = cp.id;
    group.add(arch, pillar);
    arches.push(arch);
  }

  const arrow = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.ConeGeometry(0.7, 2.4, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe066 }),
  );
  shaft.rotation.x = -Math.PI / 2;
  arrow.add(shaft);
  arrow.visible = track.kind !== "freeroam";
  group.add(arrow);

  return {
    group,
    arrow,
    setCheckpoint(id: number) {
      for (const arch of arches) {
        const active = arch.userData.cp === id;
        const mat = arch.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = active ? 1.8 : 0.45;
        arch.scale.setScalar(active ? 1.08 : 0.92);
      }
    },
    tick(t: number, _carS = 0) {
      void _carS;
      group.traverse((obj) => {
        if (obj.userData.flow !== undefined) {
          obj.position.y = 0.12 + Math.sin(t * 0.006 + obj.userData.flow) * 0.04;
        }
      });
    },
    pointArrow(fromX, fromY, headingDeg, toX, toY) {
      const dx = toX - fromX;
      const dy = toY - fromY;
      const ang = Math.atan2(dx, dy);
      const fwd = headingToVec(headingDeg);
      arrow.position.set(fromX + fwd.x * 10, 3.4, -(fromY + fwd.y * 10));
      arrow.rotation.y = -ang;
    },
  };
}
