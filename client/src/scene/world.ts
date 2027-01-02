import * as THREE from "three";
import { decodePoints, OSM, networkExtent } from "../world/osm";
import { THEMES, type ThemeId, type ThemePalette } from "./themes";
import {
  asphaltTexture,
  geoFrom,
  hash01,
  mergeOrEmpty,
  pushQuad,
  signTexture,
  windowTexture,
  xz,
} from "./geom";
import { createLandmarks } from "./landmarks";

export type WorldHandles = {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  asphalt: THREE.MeshStandardMaterial;
  windows: THREE.MeshStandardMaterial;
  lamps: THREE.PointLight[];
  landmarks: THREE.Group;
  sky: THREE.Mesh;
  applyTheme: (id: ThemeId) => void;
};

function skyMaterial(theme: ThemePalette): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(theme.skyTop) },
      mid: { value: new THREE.Color(theme.skyMid) },
      bot: { value: new THREE.Color(theme.skyBottom) },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPos;
      uniform vec3 top;
      uniform vec3 mid;
      uniform vec3 bot;
      void main() {
        float h = normalize(vPos).y;
        vec3 col = mix(bot, mid, smoothstep(-0.05, 0.28, h));
        col = mix(col, top, smoothstep(0.22, 0.85, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function buildRoads(theme: ThemePalette) {
  const asphaltPos: number[] = [];
  const asphaltNrm: number[] = [];
  const asphaltUv: number[] = [];
  const asphaltIdx: number[] = [];
  const walkPos: number[] = [];
  const walkNrm: number[] = [];
  const walkUv: number[] = [];
  const walkIdx: number[] = [];
  const yellowPos: number[] = [];
  const yellowNrm: number[] = [];
  const yellowUv: number[] = [];
  const yellowIdx: number[] = [];
  const whitePos: number[] = [];
  const whiteNrm: number[] = [];
  const whiteUv: number[] = [];
  const whiteIdx: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (const road of OSM.roads) {
    const pts = decodePoints(road.p);
    const half = road.w / 2;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 0.4) continue;
      const nx = -dy / len;
      const ny = dx / len;
      const y = 0.05;
      pushQuad(
        asphaltPos, asphaltNrm, asphaltUv, asphaltIdx,
        xz(a.x + nx * half, a.y + ny * half, y),
        xz(a.x - nx * half, a.y - ny * half, y),
        xz(b.x - nx * half, b.y - ny * half, y),
        xz(b.x + nx * half, b.y + ny * half, y),
        up,
      );
      const sw = road.w >= 10 ? 1.6 : 0;
      if (sw > 0) {
        pushQuad(
          walkPos, walkNrm, walkUv, walkIdx,
          xz(a.x + nx * (half + sw), a.y + ny * (half + sw), 0.18),
          xz(a.x + nx * half, a.y + ny * half, 0.18),
          xz(b.x + nx * half, b.y + ny * half, 0.18),
          xz(b.x + nx * (half + sw), b.y + ny * (half + sw), 0.18),
          up,
        );
        pushQuad(
          walkPos, walkNrm, walkUv, walkIdx,
          xz(a.x - nx * half, a.y - ny * half, 0.18),
          xz(a.x - nx * (half + sw), a.y - ny * (half + sw), 0.18),
          xz(b.x - nx * (half + sw), b.y - ny * (half + sw), 0.18),
          xz(b.x - nx * half, b.y - ny * half, 0.18),
          up,
        );
      }
      if (road.w >= 10) {
        const yw = 0.12;
        pushQuad(
          yellowPos, yellowNrm, yellowUv, yellowIdx,
          xz(a.x + nx * yw, a.y + ny * yw, 0.055),
          xz(a.x - nx * yw, a.y - ny * yw, 0.055),
          xz(b.x - nx * yw, b.y - ny * yw, 0.055),
          xz(b.x + nx * yw, b.y + ny * yw, 0.055),
          up,
        );
      } else if (Math.floor(i % 2) === 0) {
        const ww = 0.08;
        pushQuad(
          whitePos, whiteNrm, whiteUv, whiteIdx,
          xz(a.x + nx * ww, a.y + ny * ww, 0.055),
          xz(a.x - nx * ww, a.y - ny * ww, 0.055),
          xz(b.x - nx * ww, b.y - ny * ww, 0.055),
          xz(b.x + nx * ww, b.y + ny * ww, 0.055),
          up,
        );
      }
    }
  }

  const asphalt = new THREE.MeshStandardMaterial({
    color: theme.asphalt,
    map: asphaltTexture(),
    roughness: theme.asphaltRoughness,
    metalness: theme.asphaltMetalness,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    side: THREE.DoubleSide,
    emissive: theme.id === "night" ? "#272D3B" : "#000000",
    emissiveIntensity: theme.id === "night" ? 0.22 : 0,
  });
  const walk = new THREE.MeshStandardMaterial({ color: theme.sidewalk, roughness: 0.9, side: THREE.DoubleSide });
  const yellow = new THREE.MeshStandardMaterial({
    color: theme.yellowLine,
    emissive: theme.yellowEmissive,
    emissiveIntensity: theme.yellowEmissiveIntensity,
    roughness: 0.45,
  });
  const white = new THREE.MeshStandardMaterial({ color: theme.whiteMark, roughness: 0.5 });
  return {
    asphaltMesh: new THREE.Mesh(geoFrom(asphaltPos, asphaltNrm, asphaltUv, asphaltIdx), asphalt),
    walkMesh: new THREE.Mesh(geoFrom(walkPos, walkNrm, walkUv, walkIdx), walk),
    yellowMesh: new THREE.Mesh(geoFrom(yellowPos, yellowNrm, yellowUv, yellowIdx), yellow),
    whiteMesh: new THREE.Mesh(geoFrom(whitePos, whiteNrm, whiteUv, whiteIdx), white),
    asphalt,
    walk,
    yellow,
  };
}

function buildBuildings(theme: ThemePalette) {
  const geos: THREE.BufferGeometry[] = [];
  const arcade: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  for (let bi = 0; bi < OSM.buildings.length; bi++) {
    const b = OSM.buildings[bi];
    const pts = decodePoints(b.p);
    if (pts.length < 4) continue;
    const h = Math.max(6, b.h);
    const pos: number[] = [];
    const nrm: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const c = pts[i + 1];
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const n = new THREE.Vector3(dy / len, 0, dx / len);
      pushQuad(
        pos, nrm, uv, idx,
        xz(a.x, a.y, 3.1),
        xz(c.x, c.y, 3.1),
        xz(c.x, c.y, h),
        xz(a.x, a.y, h),
        n,
      );
    }
    const g = geoFrom(pos, nrm, uv, idx);
    geos.push(g);
    const ap: number[] = [];
    const an: number[] = [];
    const au: number[] = [];
    const ai: number[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const c = pts[i + 1];
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const n = new THREE.Vector3(dy / len, 0, dx / len);
      const ix = n.x * 0.06;
      const iz = n.z * 0.06;
      pushQuad(
        ap, an, au, ai,
        xz(a.x - ix, a.y + iz, 0),
        xz(c.x - ix, c.y + iz, 0),
        xz(c.x - ix, c.y + iz, 3.1),
        xz(a.x - ix, a.y + iz, 3.1),
        n,
      );
    }
    arcade.push(geoFrom(ap, an, au, ai));
    const rp: number[] = [];
    const rn: number[] = [];
    const ru: number[] = [];
    const ri: number[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 1; i < pts.length - 2; i++) {
      const base = rp.length / 3;
      for (const p of [pts[0], pts[i], pts[i + 1]]) {
        rp.push(p.x, h, -p.y);
        rn.push(up.x, up.y, up.z);
        ru.push(0, 0);
      }
      ri.push(base, base + 1, base + 2);
    }
    roofs.push(geoFrom(rp, rn, ru, ri));
  }
  const winMap = windowTexture(theme.windowLitRatio, theme.windowLitA, theme.windowLitB, theme.id === "night");
  const facade = new THREE.MeshStandardMaterial({
    color: theme.facade[0],
    map: winMap,
    roughness: 0.72,
    metalness: 0.04,
    emissive: theme.id === "night" ? theme.windowLitA : "#000000",
    emissiveMap: winMap,
    emissiveIntensity: theme.id === "night" ? 0.55 : 0.04,
  });
  const arcadeMat = new THREE.MeshStandardMaterial({ color: theme.buildingArcade, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: theme.metalRoof, roughness: 0.7 });
  return {
    walls: new THREE.Mesh(mergeOrEmpty(geos), facade),
    arcade: new THREE.Mesh(mergeOrEmpty(arcade), arcadeMat),
    roofs: new THREE.Mesh(mergeOrEmpty(roofs), roofMat),
    facade,
    arcadeMat,
    roofMat,
    winMap,
  };
}

function buildParks(theme: ThemePalette) {
  const geos: THREE.BufferGeometry[] = [];
  for (const park of OSM.parks) {
    const pts = decodePoints(park.p);
    if (pts.length < 4) continue;
    const pos: number[] = [];
    const nrm: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 1; i < pts.length - 2; i++) {
      const base = pos.length / 3;
      for (const p of [pts[0], pts[i], pts[i + 1]]) {
        pos.push(p.x, 0.03, -p.y);
        nrm.push(up.x, up.y, up.z);
        uv.push(0, 0);
      }
      idx.push(base, base + 1, base + 2);
    }
    geos.push(geoFrom(pos, nrm, uv, idx));
  }
  return new THREE.Mesh(mergeOrEmpty(geos), new THREE.MeshStandardMaterial({ color: theme.treeB, roughness: 0.95 }));
}

function buildTrees(theme: ThemePalette) {
  const positions: Array<{ x: number; y: number; s: number; tier: number }> = [];
  let seed = 1;
  for (const road of OSM.roads) {
      if (road.w < 7) continue;
    const pts = decodePoints(road.p);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 10) continue;
      const nx = -dy / len;
      const ny = dx / len;
      seed += 1;
      if (hash01(seed) < 0.45) continue;
      const side = hash01(seed + 9) > 0.5 ? 1 : -1;
      positions.push({
        x: a.x + nx * (road.w / 2 + 2.6) * side,
        y: a.y + ny * (road.w / 2 + 2.6) * side,
        s: 0.85 + hash01(seed + 3) * 0.5,
        tier: Math.floor(hash01(seed + 5) * 3),
      });
    }
  }
  const canopy = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1.5, 0),
    new THREE.MeshStandardMaterial({ color: theme.treeA, roughness: 0.9 }),
    Math.max(1, positions.length),
  );
  const trunk = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.16, 0.22, 1.6, 6),
    new THREE.MeshStandardMaterial({ color: "#6b4a32", roughness: 0.9 }),
    Math.max(1, positions.length),
  );
  const dummy = new THREE.Object3D();
  const colors = [theme.treeA, theme.treeB, theme.treeC];
  positions.forEach((p, i) => {
    dummy.position.set(p.x, 2.3 * p.s, -p.y);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    canopy.setMatrixAt(i, dummy.matrix);
    canopy.setColorAt(i, new THREE.Color(colors[p.tier]));
    dummy.position.set(p.x, 0.8, -p.y);
    dummy.scale.set(1, p.s, 1);
    dummy.updateMatrix();
    trunk.setMatrixAt(i, dummy.matrix);
  });
  canopy.instanceMatrix.needsUpdate = true;
  trunk.instanceMatrix.needsUpdate = true;
  if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true;
  return { canopy, trunk, canopyMat: canopy.material as THREE.MeshStandardMaterial };
}

function buildLights(theme: ThemePalette) {
  const spots: Array<{ x: number; y: number }> = [];
  for (const road of OSM.roads) {
    if (road.w < 10) continue;
    const pts = decodePoints(road.p);
    for (let i = 0; i < pts.length; i += 2) {
      spots.push({ x: pts[i].x + 4.2, y: pts[i].y });
    }
  }
  const poles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.08, 0.1, 5.4, 6),
    new THREE.MeshStandardMaterial({ color: "#8b9098", metalness: 0.4, roughness: 0.4 }),
    Math.max(1, spots.length),
  );
  const bulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.22, 8, 8),
    new THREE.MeshStandardMaterial({
      color: theme.streetlightHalo,
      emissive: theme.streetlightHalo,
      emissiveIntensity: theme.streetlightIntensity,
    }),
    Math.max(1, spots.length),
  );
  const dummy = new THREE.Object3D();
  spots.forEach((p, i) => {
    dummy.position.set(p.x, 2.7, -p.y);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.x, 5.4, -p.y);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);
  });
  poles.instanceMatrix.needsUpdate = true;
  bulbs.instanceMatrix.needsUpdate = true;
  const lamps: THREE.PointLight[] = [];
  for (let i = 0; i < Math.min(8, spots.length); i += 1) {
    const light = new THREE.PointLight(theme.streetlightHalo, 0, 28, 2);
    light.position.set(spots[i * 7 % spots.length].x, 5.4, -spots[i * 7 % spots.length].y);
    lamps.push(light);
  }
  return { poles, bulbs, lamps, spots, bulbMat: bulbs.material as THREE.MeshStandardMaterial };
}

function buildSigns() {
  const group = new THREE.Group();
  const labels = ["佳里鹽風", "糖廠冰菓", "夜市豆花", "鹽埕豆花", "蔗香古早味", "圓環冰室"];
  const colors = ["#D94E41", "#2FA4A9", "#E89B3C", "#146B43"];
  let n = 0;
  for (const road of OSM.roads) {
    if (!["中山路", "延平路", "光復路", "新生路"].includes(road.n)) continue;
    const pts = decodePoints(road.p);
    for (let i = 0; i < pts.length; i += 3) {
      const tex = signTexture(labels[n % labels.length], colors[n % colors.length], "#ffffff");
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 1.3),
        new THREE.MeshStandardMaterial({ map: tex, emissive: "#ffffff", emissiveIntensity: 0.12, side: THREE.DoubleSide }),
      );
      mesh.position.set(pts[i].x + 6.5, 3.4, -pts[i].y);
      group.add(mesh);
      n += 1;
      if (n > 28) return group;
    }
  }
  return group;
}

function buildWaterTowers() {
  const mesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.7, 0.7, 1.3, 10),
    new THREE.MeshStandardMaterial({ color: "#C7CFD6", metalness: 0.55, roughness: 0.35 }),
    Math.max(1, Math.min(180, OSM.buildings.length)),
  );
  const dummy = new THREE.Object3D();
  let i = 0;
  for (const b of OSM.buildings) {
    if (i >= mesh.count) break;
    if (hash01(i + 4) < 0.55) continue;
    const pts = decodePoints(b.p);
    dummy.position.set(pts[0].x, b.h + 0.8, -pts[0].y);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    i += 1;
  }
  mesh.count = Math.max(1, i);
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

export function createWorld(themeId: ThemeId): WorldHandles {
  const theme = THEMES[themeId];
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(theme.fogColor, theme.fogDensity);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 24, 16), skyMaterial(theme));
  scene.add(sky);
  const disc = new THREE.Mesh(
    new THREE.SphereGeometry(themeId === "night" ? 28 : 36, 16, 16),
    new THREE.MeshBasicMaterial({ color: themeId === "night" ? theme.moonDisc : theme.sunDisc }),
  );
  disc.name = "sky-disc";
  scene.add(disc);

  const hemi = new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, theme.hemiIntensity);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(theme.keyColor, theme.keyIntensity);
  const elev = THREE.MathUtils.degToRad(theme.keyElevationDeg);
  sun.position.set(Math.cos(elev) * 180, Math.sin(elev) * 180, 80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.04;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 420;
  sun.shadow.camera.left = -80;
  sun.shadow.camera.right = 80;
  sun.shadow.camera.top = 80;
  sun.shadow.camera.bottom = -80;
  scene.add(sun);
  scene.add(sun.target);

  const extent = networkExtent();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(extent.maxX - extent.minX + 400, extent.maxY - extent.minY + 400),
    new THREE.MeshStandardMaterial({ color: theme.ground, roughness: 0.95 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((extent.minX + extent.maxX) / 2, 0, -(extent.minY + extent.maxY) / 2);
  ground.receiveShadow = true;
  scene.add(ground);

  const roads = buildRoads(theme);
  roads.asphaltMesh.receiveShadow = true;
  scene.add(roads.asphaltMesh, roads.walkMesh, roads.yellowMesh, roads.whiteMesh);
  const buildings = buildBuildings(theme);
  buildings.walls.castShadow = true;
  buildings.walls.receiveShadow = true;
  scene.add(buildings.walls, buildings.arcade, buildings.roofs);
  scene.add(buildParks(theme));
  const trees = buildTrees(theme);
  scene.add(trees.canopy, trees.trunk);
  const lights = buildLights(theme);
  scene.add(lights.poles, lights.bulbs);
  for (const lamp of lights.lamps) scene.add(lamp);
  scene.add(buildSigns());
  scene.add(buildWaterTowers());
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(13.2, 22.4, 64),
    roads.asphalt,
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.045;
  ring.receiveShadow = true;
  scene.add(ring);
  const haloMat = new THREE.MeshBasicMaterial({
    color: theme.streetlightHalo,
    transparent: true,
    opacity: themeId === "night" ? 0.35 : 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const haloGeo = new THREE.CircleGeometry(3.4, 16);
  const haloCount = Math.max(1, Math.min(160, lights.spots.length));
  const halos = new THREE.InstancedMesh(haloGeo, haloMat, haloCount);
  const haloDummy = new THREE.Object3D();
  for (let i = 0; i < haloCount; i++) {
    const spot = lights.spots[i % lights.spots.length];
    haloDummy.position.set(spot.x, 0.06, -spot.y);
    haloDummy.rotation.x = -Math.PI / 2;
    haloDummy.updateMatrix();
    halos.setMatrixAt(i, haloDummy.matrix);
  }
  halos.instanceMatrix.needsUpdate = true;
  halos.frustumCulled = false;
  scene.add(halos);
  const landmarks = createLandmarks(themeId === "night");
  scene.add(landmarks);

  const applyTheme = (id: ThemeId) => {
    const next = THEMES[id];
    scene.fog = new THREE.FogExp2(next.fogColor, next.fogDensity);
    (sky.material as THREE.ShaderMaterial).uniforms.top.value.set(next.skyTop);
    (sky.material as THREE.ShaderMaterial).uniforms.mid.value.set(next.skyMid);
    (sky.material as THREE.ShaderMaterial).uniforms.bot.value.set(next.skyBottom);
    hemi.color.set(next.hemiSky);
    hemi.groundColor.set(next.hemiGround);
    hemi.intensity = next.hemiIntensity;
    sun.color.set(next.keyColor);
    sun.intensity = next.keyIntensity;
    const e = THREE.MathUtils.degToRad(next.keyElevationDeg);
    sun.position.set(Math.cos(e) * 180, Math.sin(e) * 180, 80);
    roads.asphalt.color.set(next.asphalt);
    roads.asphalt.roughness = next.asphaltRoughness;
    roads.asphalt.metalness = next.asphaltMetalness;
    roads.asphalt.emissive.set(id === "night" ? "#272D3B" : "#000000");
    roads.asphalt.emissiveIntensity = id === "night" ? 0.18 : 0;
    haloMat.opacity = id === "night" ? 0.35 : 0;
    haloMat.color.set(next.streetlightHalo);
    roads.walk.color.set(next.sidewalk);
    roads.yellow.color.set(next.yellowLine);
    roads.yellow.emissive.set(next.yellowEmissive);
    roads.yellow.emissiveIntensity = next.yellowEmissiveIntensity;
    (ground.material as THREE.MeshStandardMaterial).color.set(next.ground);
    buildings.arcadeMat.color.set(next.buildingArcade);
    buildings.roofMat.color.set(next.metalRoof);
    const prevMap = buildings.facade.map;
    const win = windowTexture(next.windowLitRatio, next.windowLitA, next.windowLitB, id === "night");
    buildings.facade.map = win;
    if (prevMap && prevMap !== win) prevMap.dispose();
    buildings.facade.emissiveMap = win;
    buildings.facade.emissive.set(id === "night" ? next.windowLitA : "#000000");
    buildings.facade.emissiveIntensity = id === "night" ? 0.55 : 0.04;
    buildings.facade.needsUpdate = true;
    trees.canopyMat.color.set(next.treeA);
    lights.bulbMat.emissiveIntensity = id === "night" ? 2.2 : next.streetlightIntensity;
    lights.bulbMat.color.set(next.streetlightHalo);
    for (const lamp of lights.lamps) {
      lamp.color.set(next.streetlightHalo);
      lamp.intensity = id === "night" ? 1.6 : 0;
    }
    const discMesh = scene.getObjectByName("sky-disc") as THREE.Mesh;
    (discMesh.material as THREE.MeshBasicMaterial).color.set(id === "night" ? next.moonDisc : next.sunDisc);
  };

  applyTheme(themeId);
  return { scene, sun, hemi, asphalt: roads.asphalt, windows: buildings.facade, lamps: lights.lamps, landmarks, sky, applyTheme };
}

export function placeSkyDisc(scene: THREE.Scene, cam: THREE.Camera, themeId: ThemeId) {
  const disc = scene.getObjectByName("sky-disc");
  if (!disc) return;
  const dir = new THREE.Vector3();
  cam.getWorldDirection(dir);
  disc.position.copy(cam.position).add(dir.multiplyScalar(900));
  disc.position.y = Math.max(disc.position.y, themeId === "night" ? 220 : 140);
}
