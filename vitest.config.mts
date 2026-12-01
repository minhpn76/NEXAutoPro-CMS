import { defineConfig } from "vitest/config";
import { config } from "dotenv";
import path from "node:path";

const env = config({ quiet: true }).parsed ?? {};

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    environment: "node",
    globalSetup: ["tests/global-setup.ts"],
    setupFiles: ["tests/setup.ts"],
    fileParallelism: false,
    env: {
      ...env,
      // Tests never touch the dev database
      DATABASE_URL: env.DATABASE_URL_TEST ?? "",
      MAIL_DRIVER: "memory",
      PAYMENTS_MOCK: "true",
      GOOGLE_WEB_CLIENT_ID: "test-client-id",
    },
  },
});
