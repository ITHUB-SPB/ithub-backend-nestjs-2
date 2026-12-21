import { defineConfig } from "vitest/config";

process.env.JWT_SECRET =
  process.env.JWT_SECRET ??
  "19581bad82493b4b4c2a2305545d0021e8cd32159a86b12d9102b495a7e90fb6";

process.env.BASE_URL = "http://localhost:3000";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: "./",
    include: ["**/*.e2e-spec.ts"],
    fileParallelism: false,
  },
});