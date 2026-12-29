/** Procedural Taiwan townhouse / arcade facade textures. Abstract motifs only. */

export type FacadeKind = "townhouse" | "arcade";

const PALETTES = [
  { wall: "#e8dcc4", tile: "#d7c7a6", frame: "#6b5a45", glass: "#8fb4c9", arcade: "#cbb89a" },
  { wall: "#d9e2ea", tile: "#c5d2dc", frame: "#4d5d6b", glass: "#7aa0b8", arcade: "#b7c4ce" },
  { wall: "#efe4d2", tile: "#e0d0b4", frame: "#7a6248", glass: "#9bb8c4", arcade: "#d2c0a4" },
  { wall: "#e4ddd0", tile: "#cfc4b2", frame: "#5c5348", glass: "#86a8b4", arcade: "#c4b8a6" },
  { wall: "#dce6d8", tile: "#c9d4c4", frame: "#4f5d4c", glass: "#8aafb0", arcade: "#bcc8b6" },
  { wall: "#eadfd4", tile: "#d8c8b8", frame: "#6a5346", glass: "#93aec0", arcade: "#d0c0b0" },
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
