import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export function xz(x: number, y: number, h = 0): THREE.Vector3 {
  return new THREE.Vector3(x, h, -y);
}

export function makeCanvas(size: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

export function canvasTexture(canvas: HTMLCanvasElement, repeat = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function asphaltTexture(): THREE.CanvasTexture {
  const canvas = makeCanvas(256);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#343840";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const v = 40 + Math.random() * 28;
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},${0.18 + Math.random() * 0.2})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 1.4, 1.4);
  }
  return canvasTexture(canvas, 18);
}

export function windowTexture(litRatio: number, litA: string, litB: string, night: boolean): THREE.CanvasTexture {
  const canvas = makeCanvas(256);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = night ? "#1b1e28" : "#cfc6b8";
  ctx.fillRect(0, 0, 256, 256);
  const cols = 6;
  const rows = 8;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const lit = Math.random() < litRatio;
      ctx.fillStyle = lit ? (Math.random() < 0.55 ? litA : litB) : night ? "#12141c" : "#8aa0b4";
      ctx.fillRect(14 + x * 40, 12 + y * 30, 22, 18);
    }
  }
  return canvasTexture(canvas, 1);
}

export function signTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const canvas = makeCanvas(256);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 240);
  ctx.fillStyle = fg;
  ctx.font = "bold 54px 'Noto Sans TC', 'PingFang TC', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = text.length > 4 ? [text.slice(0, 4), text.slice(4)] : [text];
  lines.forEach((line, i) => ctx.fillText(line, 128, 128 + (i - (lines.length - 1) / 2) * 58));
  const tex = canvasTexture(canvas, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function pushQuad(
  pos: number[],
  nrm: number[],
  uv: number[],
  idx: number[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  d: THREE.Vector3,
  normal: THREE.Vector3,
) {
  const base = pos.length / 3;
  for (const p of [a, b, c, d]) {
    pos.push(p.x, p.y, p.z);
    nrm.push(normal.x, normal.y, normal.z);
  }
  uv.push(0, 0, 1, 0, 1, 1, 0, 1);
  idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

export function geoFrom(pos: number[], nrm: number[], uv: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function mergeOrEmpty(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (!geos.length) return new THREE.BufferGeometry();
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged ?? new THREE.BufferGeometry();
}

export function hash01(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}
