import { defineConfig } from "vitest/config";

process.loadEnvFile('.env.local');

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: "./",
    include: ["**/*.e2e-spec.ts"],
    fileParallelism: false
  },
});
