import { defineConfig } from "vitest/config";

process.loadEnvFile('.env.local');

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    env: { BASE_URL: process.env.BASE_URL! },
    globals: true,
    root: "./",
    include: ["**/*.e2e-spec.ts"],
    fileParallelism: false
  },
});
