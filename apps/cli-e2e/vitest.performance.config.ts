import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { makeTestReporting } from "@agentxm/test-reporting/reporting";

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  test: {
    ...makeTestReporting({ project: "cli-e2e", suite: "cli-e2e-performance" }),
    include: ["src/ordinary-inventory-latency.e2e.test.ts"],

    maxWorkers: 1,
    testTimeout: 600_000,
  },
});
