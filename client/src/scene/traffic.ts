import * as THREE from "three";
import { OSM, nearestRoad } from "../world/osm";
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

function roadLength(flat: number[]): number {
  let length = 0;
  for (let i = 0; i < flat.length - 2; i += 2) {
    length += Math.hypot(flat[i + 2] - flat[i], flat[i + 3] - flat[i + 1]);
  }
  return length;
}

export function createTraffic(count = 32): {
  cars: TrafficCar[];
  sedan: THREE.InstancedMesh;
  truck: THREE.InstancedMesh;
  lights: THREE.InstancedMesh;
} {
  const roads = OSM.roads
    .map((r, i) => ({ r, i, len: roadLength(r.p) }))
    .filter(({ r, len }) => len > 28 && (MAJOR.has(r.n) || (r.r || "").split(";").includes("19")));
  const start = nearestRoad({ x: 0, y: 0 }, 4)?.point ?? { x: 0, y: 0 };
  roads.sort((a, b) => {
    const da = Math.hypot((a.r.p[0] ?? 0) - start.x, (a.r.p[1] ?? 0) - start.y);
    const db = Math.hypot((b.r.p[0] ?? 0) - start.x, (b.r.p[1] ?? 0) - start.y);
    return da - db;
  });
  const cars: TrafficCar[] = [];
  for (let i = 0; i < count; i++) {
    const pick = roads[i % Math.max(1, roads.length)];
    if (!pick) break;
    cars.push({
      road: pick.i,
      dist: ((i * 53) % Math.max(40, pick.len * 0.85)) + 8,
      speed: 8 + (i % 5),
      x: start.x,
      y: start.y,
      headingDeg: 0,
      kind: i % 4 === 0 ? 1 : 0,
      passed: false,
    });
  }
  stepTraffic(cars, 0);
  for (const car of cars) {
    let guard = 0;
    while (Math.hypot(car.x - start.x, car.y - start.y) < 28 && guard < 12) {
      car.dist += 36;
      stepTraffic([car], 0);
      guard += 1;
    }
  }
  const sedanCount = Math.max(1, cars.filter((c) => c.kind === 0).length);
  const truckCount = Math.max(1, cars.filter((c) => c.kind === 1).length);
  const sedan = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.85, 0.72, 4.2),
    new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.38, metalness: 0.22 }),
    sedanCount,
  );
  const truck = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.95, 1.2, 4.5),
    new THREE.MeshStandardMaterial({ color: 0x3d8fbf, roughness: 0.48, metalness: 0.14 }),
    truckCount,
  );
  const lights = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.5, 0.12, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xff2a36, emissive: 0xff2a36, emissiveIntensity: 1.6 }),
    Math.max(1, cars.length),
  );
  for (const mesh of [sedan, truck, lights]) {
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  stepTraffic(cars, 0);
  syncTrafficMeshes(cars, sedan, truck, lights);
  return { cars, sedan, truck, lights };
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
    if (len < 0.05) continue;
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
  return {
    x: last.bx,
    y: last.by,
    headingDeg: (Math.atan2(last.bx - last.ax, last.by - last.ay) * 180) / Math.PI,
    length,
  };
}

export function stepTraffic(cars: TrafficCar[], dt: number) {
  for (const car of cars) {
    const road = OSM.roads[car.road];
    if (!road) continue;
    car.dist += car.speed * Math.max(0, dt);
    const pose = pointAlong(road.p, car.dist);
    if (!Number.isFinite(pose.x) || !Number.isFinite(pose.y)) continue;
    const side = headingToVec(pose.headingDeg + 90);
    car.x = pose.x + side.x * 2.15;
    car.y = pose.y + side.y * 2.15;
    car.headingDeg = pose.headingDeg;
  }
}

export function syncTrafficMeshes(
  cars: TrafficCar[],
  sedan: THREE.InstancedMesh,
  truck: THREE.InstancedMesh,
  lights?: THREE.InstancedMesh,
) {
  const dummy = new THREE.Object3D();
  let si = 0;
  let ti = 0;
  let li = 0;
  for (const car of cars) {
    dummy.position.set(car.x, car.kind ? 0.72 : 0.5, -car.y);
    dummy.rotation.set(0, THREE.MathUtils.degToRad(-car.headingDeg), 0);
    dummy.updateMatrix();
    if (car.kind === 0) sedan.setMatrixAt(si++, dummy.matrix);
    else truck.setMatrixAt(ti++, dummy.matrix);
    if (lights) {
      const back = headingToVec(car.headingDeg + 180);
      dummy.position.set(car.x + back.x * 2.1, 0.52, -(car.y + back.y * 2.1));
      dummy.updateMatrix();
      lights.setMatrixAt(li++, dummy.matrix);
    }
  }
  sedan.instanceMatrix.needsUpdate = true;
  truck.instanceMatrix.needsUpdate = true;
  if (lights) lights.instanceMatrix.needsUpdate = true;
}

export function detectOvertake(cars: TrafficCar[], px: number, py: number, speed: number): TrafficCar | null {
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

export function trafficMoved(cars: TrafficCar[], prev: Array<{ x: number; y: number }>): boolean {
  return cars.some((c, i) => prev[i] && Math.hypot(c.x - prev[i].x, c.y - prev[i].y) > 0.4);
}
