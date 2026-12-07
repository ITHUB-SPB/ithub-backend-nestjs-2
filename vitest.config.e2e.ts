import { defineConfig } from "vitest/config";
import { loadEnvFile } from 'node:process';

loadEnvFile('.env.local');
process.env.DATABASE_DB = 'dev_test';
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: "./",
    include: ["**/*.e2e-spec.ts"],
    fileParallelism: false,
    hookTimeout: 30000
  },
});
