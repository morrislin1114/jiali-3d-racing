import type { TrackRuntime } from "../game/track";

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
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const n of track.nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x);
    maxY = Math.max(maxY, n.y);
  }
  const pad = 10;
  const sx = (w - pad * 2) / Math.max(1, maxX - minX);
  const sy = (h - pad * 2) / Math.max(1, maxY - minY);
  const s = Math.min(sx, sy);
  const tx = (x: number) => pad + (x - minX) * s;
  const ty = (y: number) => h - (pad + (y - minY) * s);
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
