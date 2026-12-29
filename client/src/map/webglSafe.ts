import * as THREE from "three";

export function isPowerOfTwo(value: number): boolean {
  return value > 0 && (value & (value - 1)) === 0;
}

export function disableMaterialFog(material: THREE.Material | THREE.Material[] | undefined) {
  if (!material) return;
  const list = Array.isArray(material) ? material : [material];
  for (const item of list) {
    if (item && "fog" in item) item.fog = false;
  }
}

export function disableObjectFog(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    disableMaterialFog(mesh.material);
  });
}

export function configureCanvasTexture(tex: THREE.CanvasTexture) {
  const image = tex.image as { width?: number; height?: number } | undefined;
  const width = image?.width ?? 0;
  const height = image?.height ?? 0;
  if (!isPowerOfTwo(width) || !isPowerOfTwo(height)) {
    throw new Error(`CanvasTexture must be power-of-two, got ${width}×${height}`);
  }
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function clearSceneFog(scene: THREE.Scene) {
  scene.fog = null;
}
