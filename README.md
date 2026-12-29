# 台南佳里實景 3D 多人網頁賽車

虛構街景巡航作品。單人計時賽可離線遊玩；多人模式需另外部署 WebSocket 伺服器。

預設鏡頭為貼地街景追尾。可用滾輪、雙指縮放或 ＋／－ 在 zoom 16.0–19.8 間調整，並以鳥瞰／標準追尾／貼地街景切換鏡頭。手機預設自動加速，可用底部滑動方向盤或加大左右按鍵。

本作品與臺南市政府、佳里金唐殿、蕭壠文化園區及任何公私機構無合作、贊助或背書關係。

## 結構

- `client/`：Vite + TypeScript + MapLibre GL JS + Three.js
- `server/`：Node.js WebSocket 房間伺服器，`GET`/`HEAD /health`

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

圖資 © OpenStreetMap contributors，ODbL 1.0。線上預設底圖為內政部國土測繪中心正射影像（NLSC WMTS PHOTO2），由瀏覽器即時串流載入。本作品非內政部國土測繪中心官方出品或授權合作。
