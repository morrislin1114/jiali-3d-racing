# 台南佳里實景 3D 多人網頁賽車

虛構街景巡航作品。單人計時賽可離線遊玩；多人模式需另外部署 WebSocket 伺服器。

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

圖資 © OpenStreetMap contributors，ODbL 1.0。
