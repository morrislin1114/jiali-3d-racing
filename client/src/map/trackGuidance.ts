import * as THREE from "three";
import type { TrackNode, TrackRuntime } from "../game/track";
import {
  curvatureColor,
  detectMajorCorners,
  upcomingCurvature,
  type MajorCorner,
} from "../game/turnGuidance";
import {
  buildLightWallSegments,
  closedLoopCenter,
  wallSegmentIsSafe,
  type WallPoint,
} from "./lightWalls";
import { configureCanvasTexture } from "./webglSafe";

function mat(color: number, extras: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.55,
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

function hexColor(css: string): number {
  return Number.parseInt(css.slice(1), 16);
}

function addWallRibbon(
  scene: THREE.Scene,
  segmentsIn: Array<[WallPoint, WallPoint]>,
  center: TrackNode[],
  color: number,
) {
  const segments = segmentsIn.filter(([a, b]) => wallSegmentIsSafe(a, b, center));
  const positions: number[] = [];
  const indices: number[] = [];
  for (const [a, b] of segments) {
    const i = positions.length / 3;
    positions.push(a.x, 0.12, -a.y, a.x, 1.55, -a.y, b.x, 0.12, -b.y, b.x, 1.55, -b.y);
    indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  }
  if (!positions.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  scene.add(
    new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
      }),
    ),
  );

  const railPos: number[] = [];
  const railIdx: number[] = [];
  for (const [a, b] of segments) {
    const i = railPos.length / 3;
    railPos.push(a.x, 1.55, -a.y, b.x, 1.55, -b.y);
    railIdx.push(i, i + 1);
  }
  const railGeo = new THREE.BufferGeometry();
  railGeo.setAttribute("position", new THREE.Float32BufferAttribute(railPos, 3));
  railGeo.setIndex(railIdx);
  scene.add(
    new THREE.LineSegments(
      railGeo,
      new THREE.LineBasicMaterial({
        color: 0x9ef6ff,
        transparent: true,
        opacity: 0.95,
        fog: false,
      }),
    ),
  );
}

function addRacingCurbs(scene: THREE.Scene, track: TrackRuntime) {
  const geo = new THREE.BoxGeometry(0.62, 0.18, 1.85);
  const red = mat(0xff2a2a, { emissive: 0x7a1010, emissiveIntensity: 0.45, roughness: 0.38 });
  const white = mat(0xfff7f0, { emissive: 0x665544, emissiveIntensity: 0.22, roughness: 0.32 });
  const half = track.widthM / 2 + 0.18;
  let stripe = 0;
  let acc = 0;
  for (let i = 1; i < track.nodes.length; i++) {
    acc += Math.hypot(track.nodes[i].x - track.nodes[i - 1].x, track.nodes[i].y - track.nodes[i - 1].y);
    if (acc < 1.85) continue;
    acc = 0;
    const n = track.nodes[i];
    const material = stripe % 2 === 0 ? red : white;
    stripe += 1;
    for (const side of [half, -half]) {
      const p = lateral(n, side);
      const curb = new THREE.Mesh(geo, material);
      curb.position.set(p.x, 0.12, -p.y);
      curb.rotation.y = (-n.headingDeg * Math.PI) / 180;
      scene.add(curb);
    }
  }
}

function addCurvatureCenterline(scene: THREE.Scene, track: TrackRuntime) {
  const nodes = track.nodes;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const color = new THREE.Color();
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const band = upcomingCurvature(track, n.s, 40);
    const css = band === "sharp" ? "#ff3d00" : band === "medium" ? "#ffb300" : "#00e5ff";
    color.set(css);
    const left = lateral(n, 0.22);
    const right = lateral(n, -0.22);
    positions.push(left.x, 0.17, -left.y, right.x, 0.17, -right.y);
    colors.push(color.r, color.g, color.b, color.r, color.g, color.b);
    if (i < nodes.length - 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  scene.add(
    new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.96,
        fog: false,
      }),
    ),
  );
}

function createTurnBoardTexture(direction: "left" | "right", sharp: boolean): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = sharp ? "#ff3d00" : "#ffb300";
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "#111111";
    ctx.fillRect(14, 14, 228, 228);
    ctx.fillStyle = sharp ? "#ff3d00" : "#ffe066";
    ctx.font = "bold 148px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(direction === "left" ? "↰" : "↱", 128, 138);
  }
  return configureCanvasTexture(new THREE.CanvasTexture(canvas));
}

function createTurnBoard(direction: "left" | "right", sharp: boolean): THREE.Group {
  const g = new THREE.Group();
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.16, 3.4, 8),
    mat(0xd9dee6, { metalness: 0.45, roughness: 0.28 }),
  );
  post.position.y = 1.7;
  const tex = createTurnBoardTexture(direction, sharp);
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 3.2),
    new THREE.MeshBasicMaterial({ map: tex, fog: false, side: THREE.DoubleSide }),
  );
  board.position.set(0, 3.35, 0);
  board.rotation.y = Math.PI;
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.55, 3.55),
    new THREE.MeshBasicMaterial({
      color: sharp ? 0xff3d00 : 0xffb300,
      transparent: true,
      opacity: 0.34,
      fog: false,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  glow.position.set(0, 3.35, 0.04);
  glow.rotation.y = Math.PI;
  g.add(post, glow, board);
  return g;
}

function placeTurnBoards(scene: THREE.Scene, track: TrackRuntime, corners: MajorCorner[]) {
  for (const corner of corners) {
    const outer = corner.direction === "right" ? -1 : 1;
    const offsets = [-22, -6, 12];
    for (const ds of offsets) {
      const s = Math.max(0, Math.min(track.lengthM, corner.s + ds));
      const node = track.nodes.reduce((best, n) => (Math.abs(n.s - s) < Math.abs(best.s - s) ? n : best), track.nodes[0]);
      const p = lateral(node, outer * (track.widthM / 2 + 2.4));
      const board = createTurnBoard(corner.direction, corner.severity === "sharp");
      board.position.set(p.x, 0, -p.y);
      board.rotation.y = (-node.headingDeg * Math.PI) / 180;
      scene.add(board);
    }
  }
}

export type GuidanceHandle = {
  update: (timeMs: number) => void;
  corners: MajorCorner[];
};

export function buildTrackGuidance(scene: THREE.Scene, track: TrackRuntime): GuidanceHandle {
  addRacingCurbs(scene, track);
  const walls = buildLightWallSegments(track);
  const center = closedLoopCenter(track);
  addWallRibbon(scene, walls.left, center, 0x3df0ff);
  addWallRibbon(scene, walls.right, center, 0x3df0ff);
  addCurvatureCenterline(scene, track);

  const corners = detectMajorCorners(track);
  placeTurnBoards(scene, track, corners);

  const chevrons: Array<{ mesh: THREE.Mesh; s: number; material: THREE.MeshBasicMaterial }> = [];
  const shape = new THREE.Shape();
  const addChevron = (y0: number) => {
    shape.moveTo(0, y0 + 0.72);
    shape.lineTo(0.62, y0 - 0.28);
    shape.lineTo(0.28, y0 - 0.28);
    shape.lineTo(0, y0 + 0.18);
    shape.lineTo(-0.28, y0 - 0.28);
    shape.lineTo(-0.62, y0 - 0.28);
    shape.closePath();
  };
  addChevron(0.85);
  addChevron(0.15);
  addChevron(-0.55);
  const geo = new THREE.ShapeGeometry(shape);
  const spacing = 12;
  for (let s = 6; s < track.lengthM - 4; s += spacing) {
    const material = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      fog: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, material);
    chevrons.push({ mesh, s, material });
    scene.add(mesh);
  }

  const placeChevron = (mesh: THREE.Mesh, material: THREE.MeshBasicMaterial, s: number) => {
    const wrapped = ((s % track.lengthM) + track.lengthM) % track.lengthM;
    const node = track.nodes.reduce(
      (best, n) => (Math.abs(n.s - wrapped) < Math.abs(best.s - wrapped) ? n : best),
      track.nodes[0],
    );
    const band = upcomingCurvature(track, node.s, 36);
    material.color.set(curvatureColor(band));
    mesh.position.set(node.x, 0.2, -node.y);
    mesh.rotation.set(-Math.PI / 2, 0, (-node.headingDeg * Math.PI) / 180);
  };
  for (const c of chevrons) placeChevron(c.mesh, c.material, c.s);

  return {
    corners,
    update(timeMs: number) {
      const flow = (timeMs / 1000) * 9.5;
      for (const c of chevrons) placeChevron(c.mesh, c.material, c.s + flow);
    },
  };
}

export function guidanceAccentColors() {
  return {
    curbRed: 0xff2a2a,
    curbWhite: 0xfff7f0,
    wall: 0x3df0ff,
    chevron: 0xfff4c2,
    straight: hexColor("#00e5ff"),
    medium: hexColor("#ffb300"),
    sharp: hexColor("#ff3d00"),
  };
}
