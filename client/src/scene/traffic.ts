import * as THREE from "three";
import { OSM } from "../world/osm";
import { headingToVec } from "../game/geo";

export type TrafficCar = {
  road: number;
  dist: number;
  speed: number;
  x: number;
  y: number;
  headingDeg: number;
  kind: 0 | 1;
  passed: boolean;
};

const MAJOR = new Set(["中山路", "延平路", "光復路", "新生路", "佳東路", "文化路", "忠孝路", "中央公路", "仁愛路"]);

export function createTraffic(count = 36): { cars: TrafficCar[]; sedan: THREE.InstancedMesh; truck: THREE.InstancedMesh } {
  const roads = OSM.roads
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => MAJOR.has(r.n) || (r.r || "").split(";").includes("19"));
  const cars: TrafficCar[] = [];
  for (let i = 0; i < count; i++) {
    const pick = roads[i % Math.max(1, roads.length)];
    if (!pick) break;
    cars.push({
      road: pick.i,
      dist: (i * 37) % 200,
      speed: 7 + (i % 5),
      x: 0,
      y: 0,
      headingDeg: 0,
      kind: i % 4 === 0 ? 1 : 0,
      passed: false,
    });
  }
  const sedan = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.8, 0.7, 4.1),
    new THREE.MeshStandardMaterial({ color: 0xd9dde3, roughness: 0.4, metalness: 0.2 }),
    Math.max(1, cars.filter((c) => c.kind === 0).length),
  );
  const truck = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.9, 1.15, 4.4),
    new THREE.MeshStandardMaterial({ color: 0x3d7ea6, roughness: 0.5, metalness: 0.12 }),
    Math.max(1, cars.filter((c) => c.kind === 1).length),
  );
  sedan.castShadow = true;
  truck.castShadow = true;
  return { cars, sedan, truck };
}

function pointAlong(flat: number[], distM: number): { x: number; y: number; headingDeg: number; length: number } {
  let length = 0;
  const segs: Array<{ ax: number; ay: number; bx: number; by: number; len: number }> = [];
  for (let i = 0; i < flat.length - 2; i += 2) {
    const ax = flat[i];
    const ay = flat[i + 1];
    const bx = flat[i + 2];
    const by = flat[i + 3];
    const len = Math.hypot(bx - ax, by - ay);
    segs.push({ ax, ay, bx, by, len });
    length += len;
  }
  if (!segs.length) return { x: flat[0] ?? 0, y: flat[1] ?? 0, headingDeg: 0, length: 1 };
  let remain = ((distM % length) + length) % length;
  for (const s of segs) {
    if (remain <= s.len) {
      const t = s.len ? remain / s.len : 0;
      return {
        x: s.ax + (s.bx - s.ax) * t,
        y: s.ay + (s.by - s.ay) * t,
        headingDeg: (Math.atan2(s.bx - s.ax, s.by - s.ay) * 180) / Math.PI,
        length,
      };
    }
    remain -= s.len;
  }
  const last = segs[segs.length - 1];
  return { x: last.bx, y: last.by, headingDeg: 0, length };
}

export function stepTraffic(cars: TrafficCar[], dt: number) {
  for (const car of cars) {
    const road = OSM.roads[car.road];
    if (!road) continue;
    car.dist += car.speed * dt;
    const pose = pointAlong(road.p, car.dist);
    const side = headingToVec(pose.headingDeg + 90);
    car.x = pose.x + side.x * 2.1;
    car.y = pose.y + side.y * 2.1;
    car.headingDeg = pose.headingDeg;
  }
}

export function syncTrafficMeshes(cars: TrafficCar[], sedan: THREE.InstancedMesh, truck: THREE.InstancedMesh) {
  const dummy = new THREE.Object3D();
  let si = 0;
  let ti = 0;
  for (const car of cars) {
    dummy.position.set(car.x, car.kind ? 0.7 : 0.5, -car.y);
    dummy.rotation.set(0, THREE.MathUtils.degToRad(-car.headingDeg), 0);
    dummy.updateMatrix();
    if (car.kind === 0) sedan.setMatrixAt(si++, dummy.matrix);
    else truck.setMatrixAt(ti++, dummy.matrix);
  }
  sedan.instanceMatrix.needsUpdate = true;
  truck.instanceMatrix.needsUpdate = true;
}

export function detectOvertake(
  cars: TrafficCar[],
  px: number,
  py: number,
  speed: number,
): TrafficCar | null {
  if (speed < 16) return null;
  for (const car of cars) {
    const d = Math.hypot(px - car.x, py - car.y);
    if (d < 5.4 && d > 2.2 && !car.passed) {
      car.passed = true;
      return car;
    }
    if (d > 14) car.passed = false;
  }
  return null;
}
