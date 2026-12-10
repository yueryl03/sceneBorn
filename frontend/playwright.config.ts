import { defineConfig } from "@playwright/test";
const port = Number(process.env.SCENEBORN_TEST_PORT || 3217);
const apiServer = (offset: number, mode: string) => ({
  command:
    "../.venv/bin/python ../backend/tests/serve_api.py " +
    (port + offset) +
    " " +
    mode,
  url: "http://127.0.0.1:" + (port + offset) + "/api/health",
  reuseExistingServer: false,
  timeout: 60000,
});
const studio = (offset: number, mode: string) => ({
  command: "npm run start -- --hostname 127.0.0.1 --port " + (port + offset),
  url: "http://127.0.0.1:" + (port + offset),
  reuseExistingServer: false,
  env: {
    SCENEBORN_MODE: mode,
    SCENEBORN_API_URL: "http://127.0.0.1:" + (port + offset + 100),
  },
  timeout: 90000,
});
export default defineConfig({
  testDir: "./e2e",
  timeout: 45000,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:" + port,
    viewport: { width: 1440, height: 900 },
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
    },
  },
  webServer: [
    apiServer(100, "demo"),
    apiServer(101, "live"),
    studio(0, "demo"),
    studio(1, "live"),
  ],
});
