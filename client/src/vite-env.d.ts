/// <reference types="vite/client" />

declare module "*?worker&url" {
  const src: string;
  export default src;
}

interface ImportMetaEnv {
  readonly VITE_WS_URL?: string;
  readonly VITE_BASE_PATH?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
