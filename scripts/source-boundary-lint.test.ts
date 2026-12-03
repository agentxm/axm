import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

/**
 * The production machine-output boundary is enforced by the `axm-policy`
 * ESLint rules. Flat config replaces a rule's options wholesale, so
 * restrictions expressed as `no-restricted-syntax` selectors were silently
 * dropped by a later block matching the same files. Dedicated rule keys are
 * what let the boundary scoping compose, and the reachability case below
 * guards that directly through the repository's real flat configuration.
 */

const repoRoot = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");

/** A production module subject to every boundary rule. */
const PRODUCTION_SOURCE = "apps/cli/src/root/list/command.ts";

/**
 * How long the first lint in this file may take. ESLint resolves the flat
 * configuration once per process, and this repository's configuration is large
 * enough that the resolution alone exceeds the default case timeout.
 */
const CONFIG_RESOLUTION_TIMEOUT = 120_000;

describe("production source boundary lint rules", () => {
  it(
    "keeps the boundary rules reachable alongside the co-located restrictions",
    async () => {
      const eslint = new ESLint({ cwd: repoRoot });
      const [result] = await eslint.lintText("process.stdout.write(String(new Date()));", {
        filePath: PRODUCTION_SOURCE,
      });
      const reported = new Set((result?.messages ?? []).map((message) => message.ruleId));
      // A later flat-config block must not silently replace either restriction.
      expect(reported).toContain("axm-policy/no-direct-process-output");
      expect(reported).toContain("no-restricted-syntax");
    },
    CONFIG_RESOLUTION_TIMEOUT,
  );
});

/**
 * The domain and role matrices are proved with real forbidden imports between
 * real projects. Each probe path is an existing production file so the
 * type-aware parser resolves it; the linted text replaces its content.
 */
describe("module boundary constraints", () => {
  it(
    "keeps engineering libraries out of runtime packages",
    async () => {
      const eslint = new ESLint({ cwd: repoRoot });
      const [result] = await eslint.lintText('import "@agentxm/test-support";', {
        filePath: "packages/core/workspace-kernel/src/planning/index.ts",
      });
      expect((result?.messages ?? []).map((message) => message.ruleId)).toContain(
        "@nx/enforce-module-boundaries",
      );
    },
    CONFIG_RESOLUTION_TIMEOUT,
  );

  it("confines the generic domain to itself", async () => {
    // The fixture path keeps this rule independent of host-primitives. Inspect the effective configuration for
    // production and test files, not every partial block in the flat config.
    const eslint = new ESLint({ cwd: repoRoot });
    for (const [file, allowed] of [
      ["packages/generic/example/src/index.ts", ["domain:generic"]],
      ["packages/generic/example/src/index.test.ts", ["domain:generic", "role:tooling"]],
    ] as const) {
      const config: unknown = await eslint.calculateConfigForFile(file);
      if (typeof config !== "object" || config === null || !("rules" in config)) {
        throw new Error(`No resolved ESLint rules for ${file}`);
      }
      const rules: unknown = config.rules;
      if (typeof rules !== "object" || rules === null) throw new Error("Invalid resolved rules");
      const rule: unknown = Reflect.get(rules, "@nx/enforce-module-boundaries");
      if (!Array.isArray(rule) || typeof rule[1] !== "object" || rule[1] === null) {
        throw new Error(`No resolved module-boundary options for ${file}`);
      }
      const constraints: unknown = Reflect.get(rule[1], "depConstraints");
      const genericRows = (Array.isArray(constraints) ? constraints : [])
        .filter(
          (constraint) =>
            typeof constraint === "object" &&
            constraint !== null &&
            Reflect.get(constraint, "sourceTag") === "domain:generic",
        )
        .map((constraint) => Reflect.get(constraint, "onlyDependOnLibsWithTags"));
      expect(genericRows, file).toEqual([allowed]);
    }
  });
});
