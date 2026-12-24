import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:4298/__studio/";
export default defineConfig({
  timeout: 90000,
  use: {
    channel: "chrome",
    baseURL,
    viewport: { width: 1440, height: 960 },
    launchOptions: {
      args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
    },
  },
  webServer: [
    {
      command: "npx vite demo --host 127.0.0.1 --port 4297 --strictPort",
      url: "http://127.0.0.1:4297/",
    },
    {
      env: { CUTLET_PROJECTS: "projects/.test/" + Date.now() },
      command:
        "node server.mjs --game http://127.0.0.1:4297 --port 4298 --project test",
      url: baseURL,
    },
  ],
});
