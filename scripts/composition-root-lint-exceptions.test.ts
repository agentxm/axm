import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const composition = "no-restricted-imports";
const handler = "@typescript-eslint/no-restricted-imports";

// Resolve the repository's rules and file exceptions. These two syntax rules
// need no TypeScript project or unrelated checks on the inline import.
const eslint = new ESLint({
  cwd: path.resolve(fileURLToPath(new URL(".", import.meta.url)), ".."),
  ruleFilter: ({ ruleId }) => ruleId === composition || ruleId === handler,
  overrideConfig: { languageOptions: { parserOptions: { projectService: false } } },
});

const restrictions = async (filePath: string, code: string, rule: string) => {
  const [result] = await eslint.lintText(code, { filePath });
  if (!result) throw new Error(`No lint result for ${filePath}`);
  expect(result.messages.filter(({ fatal }) => fatal)).toEqual([]);
  return result.messages.filter(({ ruleId }) => ruleId === rule).map(({ severity }) => severity);
};

const testingImport =
  'import { PlanInvocationTest } from "@agentxm/workspace-kernel/planning/testing";\nvoid PlanInvocationTest;\n';

describe("composition-root import restriction", () => {
  it.each([
    {
      kind: "environment-backed",
      code: 'import { WorkspaceCatalogLive } from "@agentxm/workspace-kernel/sources/live";\nvoid WorkspaceCatalogLive;\n',
    },
    { kind: "in-memory", code: testingImport },
  ])("rejects an $kind implementation in feature logic", async ({ code }) => {
    expect(
      await restrictions("packages/core/workspace-features/src/sync/index.ts", code, composition),
    ).toEqual([2]);
  });

  it("permits the application composition root to compose them", async () => {
    expect(await restrictions("apps/cli/src/runtime.ts", testingImport, composition)).toEqual([]);
  });
});

describe("CLI handler boundary exceptions", () => {
  const registryImport =
    'import { makeUserArchiveCache } from "@agentxm/registry-client";\nvoid makeUserArchiveCache;\n';

  it("reports a handler reaching the Registry client as an error, not a warning", async () => {
    expect(
      await restrictions("apps/cli/src/root/list/command.ts", registryImport, handler),
    ).toEqual([2]);
  });

  it("permits the exempt command families that own no feature", async () => {
    expect(
      await restrictions("apps/cli/src/root/cache/command.ts", registryImport, handler),
    ).toEqual([]);
  });
});
