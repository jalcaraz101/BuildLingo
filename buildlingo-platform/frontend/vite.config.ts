/// <reference types="vitest/config" />
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const backend = process.env.BACKEND_URL ?? "http://localhost:8020";

// Phones allow the microphone only over HTTPS. Set both paths to serve the dev site securely on Wi-Fi.
const { DEV_HTTPS_CERT: cert, DEV_HTTPS_KEY: key } = process.env;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5180,
    strictPort: true,
    https: cert && key ? { cert: readFileSync(cert), key: readFileSync(key) } : undefined,
    proxy: { "/api": backend, "/media": backend, "/django-admin": backend, "/static": backend },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/test/setup.ts",
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
