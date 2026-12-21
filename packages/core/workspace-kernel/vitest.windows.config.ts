import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { makeTestReporting } from "@agentxm/test-reporting/reporting";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  root: projectRoot,
  test: {
    ...makeTestReporting({
      project: "workspace-kernel",
      suite: "workspace-windows",
    }),
    include: [
      "src/**/*.windows.test.ts",
      "src/locations/**/*.test.ts",
      "src/settlement/authorities-refuse-overlapping-physical-boundaries.test.ts",
      "src/workspace-state/desired/settings/publication-interference.test.ts",
      "src/projection/native-publication-interference.test.ts",
    ],

    testTimeout: 120_000,
    maxWorkers: 1,
  },
});
