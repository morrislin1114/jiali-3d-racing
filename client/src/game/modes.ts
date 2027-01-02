import { dist, vecToHeading, type XY } from "./geo";
import { closeLoop, densifyPath, pathLength, routeAlongRoads } from "../world/graph";
import { LANDMARKS, landmarkLocal, nearestRoad } from "../world/osm";

export type ModeId = "freeroam" | "circuit-roundabout" | "circuit-sugar" | "circuit-grand" | "checkpoints14";

export type MedalTimes = { gold: number; silver: number; bronze: number };

export type GameMode = {
  id: ModeId;
  name: string;
  blurb: string;
  kind: "freeroam" | "circuit" | "checkpoints";
  laps: number;
  widthM: number;
  medals?: MedalTimes;
};

export const MODES: GameMode[] = [
  {
    id: "freeroam",
    name: "全佳里自由飆車",
    blurb: "開遍真實佳里街巷、圓環與四大地標，探索打卡。",
    kind: "freeroam",
    laps: 1,
    widthM: 14,
  },
  {
    id: "circuit-roundabout",
    name: "市區圓環經典賽",
    blurb: "金唐殿 → 中山路 → 佳里圓環 → 光復路 → 延平路",
    kind: "circuit",
    laps: 2,
    widthM: 13,
  },
  {
    id: "circuit-sugar",
    name: "糖廠極速衝刺賽",
    blurb: "蕭壠文化園區 → 佳東路 → 台19線大直線",
    kind: "circuit",
    laps: 2,
    widthM: 14,
  },
  {
    id: "circuit-grand",
    name: "全佳里大環線",
    blurb: "外環道路加上市區精華路段的大圈挑戰。",
    kind: "circuit",
    laps: 2,
    widthM: 14,
  },
  {
    id: "checkpoints14",
    name: "佳里全區 14 檢查點計時賽",
    blurb: "開放城市 14 座發光拱門，跟著浮空箭頭衝刺奪牌。",
    kind: "checkpoints",
    laps: 1,
    widthM: 14,
    medals: { gold: 210_000, silver: 280_000, bronze: 360_000 },
  },
];

export function modeById(id: string): GameMode {
  return MODES.find((m) => m.id === id) ?? MODES[0];
}

function snap(p: XY): XY {
  return nearestRoad(p)?.point ?? p;
}

const P = {
  temple: snap(LANDMARKS.temple),
  roundabout: snap(LANDMARKS.roundabout),
  sugar: snap(LANDMARKS.sugar),
  medical: snap(LANDMARKS.medical),
  zhongshanN: snap({ x: -40, y: 80 }),
  zhongshanS: snap({ x: -70, y: -420 }),
  guangfu: snap({ x: 180, y: -40 }),
  yanping: snap({ x: 220, y: 180 }),
  wenhua: snap({ x: -180, y: -40 }),
  xinsheng: snap({ x: -260, y: -180 }),
  zhongxiao: snap({ x: 80, y: -220 }),
  jiadong: snap({ x: 420, y: 80 }),
  hwy19: snap({ x: 80, y: 420 }),
  park: snap(landmarkLocal(23.1684, 120.1788)),
  west: snap({ x: -520, y: 40 }),
  east: snap({ x: 620, y: -80 }),
  north: snap({ x: 40, y: 780 }),
  south: snap({ x: -20, y: -720 }),
};

export function modeWaypoints(id: ModeId): XY[] {
  if (id === "circuit-roundabout") {
    return [P.temple, P.zhongshanN, P.roundabout, P.guangfu, P.yanping, P.wenhua, P.temple];
  }
  if (id === "circuit-sugar") {
    return [P.sugar, P.jiadong, P.hwy19, P.north, P.yanping, P.sugar];
  }
  if (id === "circuit-grand") {
    return [P.roundabout, P.north, P.east, P.south, P.west, P.temple, P.roundabout];
  }
  if (id === "checkpoints14") {
    return [
      P.roundabout,
      P.zhongshanN,
      P.temple,
      P.guangfu,
      P.yanping,
      P.sugar,
      P.jiadong,
      P.hwy19,
      P.north,
      P.medical,
      P.east,
      P.xinsheng,
      P.park,
      P.roundabout,
    ];
  }
  return [P.roundabout];
}

export type BuiltCourse = {
  mode: GameMode;
  nodes: Array<XY & { s: number; headingDeg: number }>;
  checkpoints: Array<XY & { id: number; radiusM: number; name: string }>;
  start: XY & { headingDeg: number };
  lengthM: number;
  closed: boolean;
};

const CHECKPOINT_NAMES = [
  "佳里圓環",
  "中山路",
  "金唐殿",
  "光復路",
  "延平路",
  "蕭壠糖廠",
  "佳東路",
  "台19線",
  "北外環",
  "佳里醫療園區",
  "東側幹道",
  "新生路",
  "佳里公園",
  "佳里圓環",
];

export function buildCourse(id: ModeId): BuiltCourse {
  const mode = modeById(id);
  if (mode.kind === "freeroam") {
    const startHit = nearestRoad(LANDMARKS.roundabout, 4);
    const start = startHit?.point ?? { x: 0, y: 0 };
    const headingDeg = startHit?.headingDeg ?? 0;
    return {
      mode,
      nodes: [{ ...start, s: 0, headingDeg }],
      checkpoints: [],
      start: { ...start, headingDeg },
      lengthM: 0,
      closed: false,
    };
  }

  const routed = closeLoop(densifyPath(routeAlongRoads(modeWaypoints(id)), 9));
  const nodes: BuiltCourse["nodes"] = [];
  let s = 0;
  for (let i = 0; i < routed.length; i++) {
    if (i > 0) s += dist(routed[i - 1], routed[i]);
    const nxt = routed[Math.min(i + 1, routed.length - 1)];
    const headingDeg = vecToHeading({ x: nxt.x - routed[i].x, y: nxt.y - routed[i].y });
    nodes.push({ ...routed[i], s, headingDeg });
  }
  const lengthM = pathLength(routed);
  const checkpoints: BuiltCourse["checkpoints"] = [];
  if (mode.kind === "checkpoints") {
    const marks = modeWaypoints(id);
    const startPt = nodes[0] ?? snap(marks[0]);
    for (let i = 0; i < 14; i++) {
      let p = snap(marks[Math.min(i, marks.length - 1)]);
      if (i === 0) {
        const ahead =
          nodes.find((n) => n.s >= 45 && dist(startPt, n) >= 45) ??
          nodes.find((n) => dist(startPt, n) >= 45) ??
          nodes[Math.min(nodes.length - 1, 12)];
        if (ahead) p = { x: ahead.x, y: ahead.y };
      }
      checkpoints.push({
        id: i + 1,
        x: p.x,
        y: p.y,
        radiusM: 18,
        name: CHECKPOINT_NAMES[i] ?? `檢查點 ${i + 1}`,
      });
    }
  } else {
    const count = 8;
    for (let i = 1; i <= count; i++) {
      const target = (lengthM * i) / (count + 0.15);
      let pick = nodes[Math.min(nodes.length - 1, Math.floor((i / (count + 1)) * nodes.length))];
      for (const n of nodes) {
        if (n.s >= target) {
          pick = n;
          break;
        }
      }
      checkpoints.push({
        id: i,
        x: pick.x,
        y: pick.y,
        radiusM: 16,
        name: `檢查點 ${i}`,
      });
    }
  }
  const start = nodes[0];
  const firstCp = checkpoints[0];
  const headingDeg =
    mode.kind === "checkpoints" && firstCp
      ? vecToHeading({ x: firstCp.x - start.x, y: firstCp.y - start.y })
      : start.headingDeg;
  return {
    mode,
    nodes,
    checkpoints,
    start: { x: start.x, y: start.y, headingDeg },
    lengthM,
    closed: true,
  };
}

export function medalFor(totalMs: number, medals: MedalTimes): "gold" | "silver" | "bronze" | "finish" {
  if (totalMs <= medals.gold) return "gold";
  if (totalMs <= medals.silver) return "silver";
  if (totalMs <= medals.bronze) return "bronze";
  return "finish";
}
