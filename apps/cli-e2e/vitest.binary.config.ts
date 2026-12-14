import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { makeTestReporting, purposeSetupFile } from "@agentxm/test-reporting/reporting";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  root: projectRoot,
  test: {
    ...makeTestReporting({ project: "cli-e2e", suite: "cli-e2e-binary" }),
    include: [
      "src/binary-smoke.e2e.test.ts",
      "src/binary-launcher.e2e.test.ts",
      "src/binary-keychain.e2e.test.ts",
      "src/binary-local-tracing.e2e.test.ts",
    ],
    setupFiles: [purposeSetupFile],
    testTimeout: 30000,
  },
});
