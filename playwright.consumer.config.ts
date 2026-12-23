import { defineConfig, devices } from "@playwright/test";

// The application that scripts/consumer.sh has built with the packed package, on its own server
const port = Number(process.env.SKG_PORT) || 4183;
const url = `http://127.0.0.1:${port}/`;

export default defineConfig({
  testDir: "consumer/browser",
  forbidOnly: true,
  retries: 0,
  use: { baseURL: url, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "firefox", use: devices["Desktop Firefox"] },
    { name: "webkit", use: devices["Desktop Safari"] },
  ],
  webServer: {
    command: "node reports/consumer/build",
    env: { HOST: "127.0.0.1", PORT: String(port) },
    url,
    reuseExistingServer: false,
  },
});
