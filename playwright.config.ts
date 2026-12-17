import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT || 8095);

export default defineConfig({
  testDir: "./tests/e2e",
  // Os passos contam uma história só: o admin monta a loja e o cliente compra.
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    actionTimeout: 10_000,
    locale: "pt-BR",
    timezoneId: "America/Manaus",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: "node tests/e2e/server.mjs",
    url: `http://localhost:${port}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: "pipe",
  },
});
