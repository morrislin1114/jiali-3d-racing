export type CarId = "saltwind" | "cane" | "nightmarket";

export type CarDef = {
  id: CarId;
  name: string;
  blurb: string;
  body: number;
  accent: number;
  cabin: number;
};

export const CARS: CarDef[] = [
  {
    id: "saltwind",
    name: "鹽風號",
    blurb: "海線低風阻車身，轉向俐落。",
    body: 0x1f8a8a,
    accent: 0xf4f1de,
    cabin: 0x12343b,
  },
  {
    id: "cane",
    name: "蔗香號",
    blurb: "糖業小鎮配色，加速厚實。",
    body: 0xc44536,
    accent: 0xf2c14e,
    cabin: 0x3d1f1a,
  },
  {
    id: "nightmarket",
    name: "夜市閃",
    blurb: "夜間霓虹塗裝，氮氣回充快。",
    body: 0x7b2cbf,
    accent: 0xffe066,
    cabin: 0x1a1028,
  },
];

export function carById(id: string): CarDef {
  return CARS.find((c) => c.id === id) ?? CARS[0];
}
