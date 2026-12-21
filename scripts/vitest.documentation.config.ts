import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { testExecution } from "@agentxm/test-reporting/execution";
import { makeTestReporting } from "@agentxm/test-reporting/reporting";

// The hosted documentation job checks citations, commands and performance targets.
// Its output directory keeps the full scripts suite results intact.
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  test: {
    ...testExecution,
    ...makeTestReporting({ project: "axm", suite: "scripts-documentation" }),
    include: [
      "markdown-command-references.test.ts",
      "documentation-requirement-citations.test.ts",
      "cli-quality-targets.test.ts",
      "acceptance-time.test.ts",
    ],
    testTimeout: 20000,
  },
});
