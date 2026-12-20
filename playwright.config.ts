import { defineConfig, devices } from "@playwright/test";

// The real-browser layer: the site's build served by its own server, under the strict policy, in the three engines.
export default defineConfig({
  testDir: "site/browser",
  // A focused test must not pass for the whole run; a flaky test is a defect to find, not to retry
  forbidOnly: true,
  retries: 0,
  workers: Number(process.env.SKG_PW_WORKERS) || 1,
  use: { baseURL: "http://127.0.0.1:4183", trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "firefox", use: devices["Desktop Firefox"] },
    { name: "webkit", use: devices["Desktop Safari"] },
  ],
  // Never a server already listening: it would test whatever holds the port, not this build
  webServer: {
    command: "node site/server.ts",
    url: "http://127.0.0.1:4183/",
    reuseExistingServer: false,
  },
});
