export const DISCLAIMERS = {
  traffic:
    "本遊戲為虛擬娛樂作品，賽道與地標係藝術化呈現，現實中請遵守道路交通安全規則，切勿模仿危險駕駛。",
  unofficial:
    "本作品與臺南市政府、佳里金唐殿、蕭壠文化園區及任何公私機構無合作、贊助或背書關係。",
  license:
    "圖資與開源授權：線上向量圖磚與離線備援 GeoJSON 衍生自 OpenStreetMap（© OpenStreetMap contributors），依 ODbL 1.0 授權；航照底圖為內政部國土測繪中心 WMTS PHOTO2 正射影像；賽道節點為獨立原創資料；MapLibre GL JS 依 BSD-3-Clause 授權；Three.js 依 MIT 授權。",
  nlscSource:
    "NLSC 正射影像來源署名：內政部國土測繪中心國土測繪圖資 WMTS PHOTO2（GoogleMapsCompatible）。",
  nlscUnofficial:
    "非官方背書聲明：本作品非內政部國土測繪中心官方出品或授權合作，僅於虛構娛樂場景中即時顯示公開航照圖磚。",
  nlscStreaming:
    "瀏覽器即時串流零快取說明：正射影像僅由使用者瀏覽器向內政部國土測繪中心 WMTS 即時載入，不經本作品伺服器代理、不快取圖磚，亦不大量下載或預先抓取。",
  contactLabel: "聯絡與下架管道",
  contactUrl: "https://github.com/morrislin1114/jiali-3d-racing/issues",
  rating: "普遍級（0+）",
  odblUrl: "https://opendatacommons.org/licenses/odbl/1-0/",
  osmCopyrightUrl: "https://www.openstreetmap.org/copyright",
  nlscUrl: "https://maps.nlsc.gov.tw/",
};

export function osmAttributionText(): string {
  return "© OpenStreetMap contributors (ODbL 1.0)";
}

export function nlscAttributionText(): string {
  return "內政部國土測繪中心（NLSC）";
}

export function raceFooterBasemapText(): string {
  return `底圖：${nlscAttributionText()} ＆ ${osmAttributionText()}`;
}

/** External Street View viewpoint near 中山路 / 金唐殿 area. Opens a third-party site. */
export const STREETVIEW_URL =
  "https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=23.16119,120.17655";

export const STREETVIEW_LINK_TEXT = "前往 Google Maps 查看真實佳里街景（另開外部網站）";
