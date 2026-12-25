import { defineConfig } from "@playwright/test";
import { ports } from "./testPorts";
const game = `http://127.0.0.1:${ports.game}`,
  baseURL = `http://127.0.0.1:${ports.studio}/__studio/`;
/** 他の作業で PC の負荷が高いと、サーバーの起動が既定の 60 秒を超える。 */
const STARTUP = 180000;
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
      command: `npx vite demo --host 127.0.0.1 --port ${ports.game} --strictPort`,
      url: game + "/",
      timeout: STARTUP,
    },
    {
      env: { CUTLET_PROJECTS: "projects/.test/" + Date.now() },
      command: `node server.mjs --game ${game} --port ${ports.studio} --project test`,
      url: baseURL,
      timeout: STARTUP,
    },
  ],
});
