export type CarId = "saltwind" | "cane" | "nightmarket";

export type CarDef = {
  id: CarId;
  name: string;
  blurb: string;
  body: number;
  accent: number;
  cabin: number;
  rim: number;
  caliper: number;
};

export const CARS: CarDef[] = [
  {
    id: "saltwind",
    name: "鹽風號",
    blurb: "珍珠白車身搭配鹽風青飾條，轉向俐落。",
    body: 0xf4f6f8,
    accent: 0x1ca3b8,
    cabin: 0x1c2533,
    rim: 0xcfd6de,
    caliper: 0x1ca3b8,
  },
  {
    id: "cane",
    name: "蔗香號",
    blurb: "糖業小鎮橘黑塗裝，金框輪圈，加速厚實。",
    body: 0xe87a24,
    accent: 0x1e2024,
    cabin: 0x1c2533,
    rim: 0xd4a74a,
    caliper: 0xd4a74a,
  },
  {
    id: "nightmarket",
    name: "夜市閃",
    blurb: "夜市霓虹紫粉塗裝，青色卡鉗，氮氣回充快。",
    body: 0x7b2cbf,
    accent: 0xff2a85,
    cabin: 0x1c2533,
    rim: 0xd8dee8,
    caliper: 0x00f0ff,
  },
];

export function carById(id: string): CarDef {
  return CARS.find((c) => c.id === id) ?? CARS[0];
}
