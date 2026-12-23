import base from "./playwright.config.ts";

// The application that scripts/consumer.sh has built with the packed package, on its own server
const url = String(base.use?.baseURL);

export default {
  ...base,
  testDir: "consumer/browser",
  webServer: {
    command: "node build",
    cwd: process.env.SKG_CONSUMER_DIR,
    env: { HOST: "127.0.0.1", PORT: new URL(url).port },
    url,
    reuseExistingServer: false,
  },
};
