import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const local = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@tanstack/react-start/server-only": local("./tests/support/server-only.ts"),
      "@": local("./src"),
    },
  },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    globalSetup: ["./tests/support/global-setup.ts"],
    setupFiles: ["./tests/support/env.ts"],
    // Os testes de integração dividem um banco real, então rodam um arquivo por vez.
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
