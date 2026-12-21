import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";
import { testExecution } from "@agentxm/test-reporting/execution";
import { makeTestReporting } from "@agentxm/test-reporting/reporting";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  root: projectRoot,
  test: {
    ...testExecution,
    ...makeTestReporting({ project: "extension-kinds" }),
    include: ["src/**/*.test.ts"],

    exclude: [...configDefaults.exclude, "src/**/*.type-test.ts"],
  },
});
