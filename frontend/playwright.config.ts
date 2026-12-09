import { defineConfig } from "@playwright/test";
const port = Number(process.env.SCENEBORN_TEST_PORT || 3217);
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
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port " + port,
    url: "http://127.0.0.1:" + port,
    reuseExistingServer: false,
    env: { SCENEBORN_MODE: "demo" },
    timeout: 90000,
  },
});
