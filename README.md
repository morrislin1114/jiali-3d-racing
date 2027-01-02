# 台南佳里 3D 飆車

虛構街景競速作品。以 OpenStreetMap 烘焙的佳里區真實路網，在純 Three.js 全螢幕場景中自由探索或進行經典賽道／14 檢查點計時賽。單人可離線遊玩；多人模式需另外部署 WebSocket 伺服器。

本作品與臺南市政府、佳里金唐殿、蕭壠文化園區及任何公私機構無合作、贊助或背書關係。

## 結構

- `client/`：Vite + TypeScript + Three.js
- `server/`：Node.js WebSocket 房間伺服器，`GET`/`HEAD /health`
- `scripts/fetch-jiali-osm.mjs`：向 Overpass 擷取佳里路網與建物並烘焙 `client/src/data/jialiOsmNetwork.json`

## 本機開發

```bash
npm install
npm run dev -w server
npm run dev -w client
```

## 驗證

```bash
npm run typecheck
npm run build
npm test
```

## 部署

1. GitHub Pages：Settings → Pages → Source 選 GitHub Actions。合併到 `main` 後會以 `VITE_BASE_PATH=/jiali-3d-racing/` 建置 `client/`。
2. Render：New → Blueprint，選此 repo 的 `render.yaml`，部署 `server/`。
3. 在 GitHub repo Variables 設定 `VITE_WS_URL=wss://<your-render-service>.onrender.com`，再重新部署 Pages。

圖資 © OpenStreetMap contributors，ODbL 1.0。
