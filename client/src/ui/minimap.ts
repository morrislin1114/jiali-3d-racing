import type { TrackRuntime } from "../game/track";

export type MinimapProjection = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  spanX: number;
  spanY: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  pad: number;
  width: number;
  height: number;
};

export function computeMinimapProjection(
  nodes: Array<{ x: number; y: number }>,
  width: number,
  height: number,
  pad = 10,
): MinimapProjection {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x);
    maxY = Math.max(maxY, n.y);
  }
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const innerW = Math.max(1, width - pad * 2);
  const innerH = Math.max(1, height - pad * 2);
  const scale = Math.min(innerW / spanX, innerH / spanY);
  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;
  return { minX, minY, maxX, maxY, spanX, spanY, scale, offsetX, offsetY, pad, width, height };
}

export function projectMinimapPoint(proj: MinimapProjection, x: number, y: number): { x: number; y: number } {
  return {
    x: proj.offsetX + (x - proj.minX) * proj.scale,
    y: proj.offsetY + (proj.maxY - y) * proj.scale,
  };
}

export function drawMinimap(
  canvas: HTMLCanvasElement,
  track: TrackRuntime,
  actors: Array<{ x: number; y: number; color: string; ghost?: boolean }>,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0b1720";
  ctx.fillRect(0, 0, w, h);
  const proj = computeMinimapProjection(track.nodes, w, h, 10);
  const tx = (x: number) => proj.offsetX + (x - proj.minX) * proj.scale;
  const ty = (y: number) => proj.offsetY + (proj.maxY - y) * proj.scale;
  ctx.strokeStyle = "#f2c14e";
  ctx.lineWidth = 2;
  ctx.beginPath();
  track.nodes.forEach((n, i) => {
    if (i === 0) ctx.moveTo(tx(n.x), ty(n.y));
    else ctx.lineTo(tx(n.x), ty(n.y));
  });
  ctx.stroke();
  for (const a of actors) {
    ctx.fillStyle = a.color;
    ctx.globalAlpha = a.ghost ? 0.45 : 1;
    ctx.beginPath();
    ctx.arc(tx(a.x), ty(a.y), a.ghost ? 3 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}
