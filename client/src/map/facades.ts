/** Procedural Taiwan townhouse / arcade facade textures. Abstract motifs only. */

export type FacadeKind = "townhouse" | "arcade";

const PALETTES = [
  { wall: "#f3e6cc", tile: "#e6d3ae", frame: "#7a654c", glass: "#a9c7d6", arcade: "#e0ccaa" },
  { wall: "#e7eef4", tile: "#d5e0e8", frame: "#5b6b78", glass: "#93b4c6", arcade: "#cdd8e0" },
  { wall: "#f6ead6", tile: "#ead8b8", frame: "#86684c", glass: "#b0c8d2", arcade: "#e4d0b0" },
  { wall: "#f0e8da", tile: "#ddd0ba", frame: "#6a5e50", glass: "#9bb8c2", arcade: "#d8cbb6" },
  { wall: "#e8f0e2", tile: "#d5e0cc", frame: "#5a6854", glass: "#9cbfbc", arcade: "#cdd8c4" },
  { wall: "#f4e6da", tile: "#e4d0be", frame: "#765c4c", glass: "#a8c0cc", arcade: "#e2d0be" },
];

const SIGN_COLORS = ["#c45c4a", "#3d7a78", "#d4a24a", "#5a6ea8", "#b86b3d", "#4f7d5a"];

function drawTiles(ctx: CanvasRenderingContext2D, w: number, h: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  const tw = 16;
  const th = 10;
  for (let y = 0; y < h; y += th) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    const offset = (Math.floor(y / th) % 2) * (tw / 2);
    for (let x = -tw; x < w + tw; x += tw) {
      ctx.beginPath();
      ctx.moveTo(x + offset, y);
      ctx.lineTo(x + offset, y + th);
      ctx.stroke();
    }
  }
}

export function createFacadeCanvas(seed: number, kind: FacadeKind = "townhouse"): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const pal = PALETTES[Math.abs(seed) % PALETTES.length];
  ctx.fillStyle = pal.wall;
  ctx.fillRect(0, 0, 256, 256);
  drawTiles(ctx, 256, 256, pal.tile);

  const arcadeH = kind === "arcade" ? 62 : 28;
  ctx.fillStyle = pal.arcade;
  ctx.fillRect(0, 256 - arcadeH, 256, arcadeH);
  ctx.fillStyle = "rgba(20, 16, 12, 0.28)";
  ctx.fillRect(0, 256 - arcadeH, 256, 10);

  const cols = 3;
  const rows = kind === "arcade" ? 3 : 4;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = 22 + c * 76;
      const y = 18 + r * 46;
      ctx.fillStyle = pal.frame;
      ctx.fillRect(x, y, 48, 34);
      ctx.fillStyle = pal.glass;
      ctx.fillRect(x + 4, y + 4, 40, 26);
      ctx.strokeStyle = pal.frame;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 24, y + 4);
      ctx.lineTo(x + 24, y + 30);
      ctx.moveTo(x + 4, y + 17);
      ctx.lineTo(x + 44, y + 17);
      ctx.stroke();
    }
  }

  const sign = SIGN_COLORS[Math.abs(seed * 3) % SIGN_COLORS.length];
  ctx.fillStyle = sign;
  ctx.fillRect(18, 256 - arcadeH - 22, 70, 16);
  ctx.fillStyle = SIGN_COLORS[(seed + 2) % SIGN_COLORS.length];
  ctx.fillRect(168, 256 - arcadeH - 22, 70, 16);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(26, 256 - arcadeH - 18, 22, 8);
  ctx.fillRect(176, 256 - arcadeH - 18, 22, 8);
  return canvas;
}

export function facadeTextureCount(): number {
  return PALETTES.length;
}
