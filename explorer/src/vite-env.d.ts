/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set to "server" to use the optional self-hosted /api/chat (Ollama) backend instead of on-device AI. */
  readonly VITE_AI_BACKEND?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
