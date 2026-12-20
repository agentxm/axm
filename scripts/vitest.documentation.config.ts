import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { testExecution } from "@agentxm/test-reporting/execution";
import { makeTestReporting, purposeSetupFile } from "@agentxm/test-reporting/reporting";

// The hosted documentation job runs these two files alone. They keep their own
// suite so a run never replaces the receipts of the whole scripts suite.
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  test: {
    ...testExecution,
    ...makeTestReporting({ project: "axm", suite: "scripts-documentation" }),
    include: ["markdown-command-references.test.ts", "documentation-requirement-citations.test.ts"],
    setupFiles: [purposeSetupFile],
    testTimeout: 20000,
  },
});
