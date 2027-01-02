import * as THREE from "three";

export type FxHandles = {
  group: THREE.Group;
  spawnSmoke: (x: number, y: number) => void;
  spawnSpark: (x: number, y: number) => void;
  addSkid: (x: number, y: number, headingDeg: number) => void;
  tick: (dt: number) => void;
};

export function createFx(): FxHandles {
  const group = new THREE.Group();
  const smoke: Array<{ mesh: THREE.Mesh; life: number }> = [];
  const sparks: Array<{ mesh: THREE.Mesh; life: number; vx: number; vy: number }> = [];
  const skids: THREE.Mesh[] = [];
  const smokeGeo = new THREE.SphereGeometry(0.28, 6, 6);
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0.45, depthWrite: false });
  const sparkGeo = new THREE.SphereGeometry(0.06, 4, 4);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });
  const skidMat = new THREE.MeshBasicMaterial({ color: 0x1a1a1a, transparent: true, opacity: 0.45, depthWrite: false });

  return {
    group,
    spawnSmoke(x, y) {
      if (smoke.length > 80) return;
      const mesh = new THREE.Mesh(smokeGeo, smokeMat.clone());
      mesh.position.set(x, 0.3, -y);
      group.add(mesh);
      smoke.push({ mesh, life: 0.7 });
    },
    spawnSpark(x, y) {
      if (sparks.length > 40) return;
      const mesh = new THREE.Mesh(sparkGeo, sparkMat);
      mesh.position.set(x, 0.4, -y);
      group.add(mesh);
      sparks.push({ mesh, life: 0.28, vx: (Math.random() - 0.5) * 8, vy: (Math.random() - 0.5) * 8 });
    },
    addSkid(x, y, headingDeg) {
      if (skids.length > 220) {
        const old = skids.shift();
        if (old) {
          group.remove(old);
          old.geometry.dispose();
        }
      }
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 1.3), skidMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = THREE.MathUtils.degToRad(-headingDeg);
      mesh.position.set(x, 0.06, -y);
      group.add(mesh);
      skids.push(mesh);
    },
    tick(dt) {
      for (let i = smoke.length - 1; i >= 0; i--) {
        const s = smoke[i];
        s.life -= dt;
        s.mesh.position.y += dt * 0.8;
        s.mesh.scale.multiplyScalar(1 + dt * 1.4);
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, s.life * 0.5);
        if (s.life <= 0) {
          group.remove(s.mesh);
          (s.mesh.material as THREE.Material).dispose();
          smoke.splice(i, 1);
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.z -= s.vy * dt;
        s.mesh.position.y += dt * 1.5;
        if (s.life <= 0) {
          group.remove(s.mesh);
          sparks.splice(i, 1);
        }
      }
    },
  };
}
