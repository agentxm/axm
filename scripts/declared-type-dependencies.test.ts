import { describe, expect, it } from "vitest";

import {
  findUndeclaredTypeDependencies,
  referencedGuardedPackages,
  type DeclarationSubject,
} from "./declared-type-dependencies.js";

const subject = (overrides: Partial<DeclarationSubject> = {}): DeclarationSubject => ({
  packageName: "@fixture/workspace-sync",
  manifestPath: "packages/fixture/workspace-sync/package.json",
  declared: new Set(["@agentxm/workspace-kernel"]),
  declarations: [],
  ...overrides,
});

describe("emitted declaration references", () => {
  it("reads every module-specifier position a declaration file uses", () => {
    const declaration = [
      'import type { A } from "@agentxm/workspace-kernel/workspace-state";',
      'export declare const a: import("@agentxm/registry-client").RegistryProblem;',
      'export * from "@agentxm/extension-model/unstable/extensions";',
      'import "@agentxm/workspace-kernel/agent-adapters";',
      'declare module "@agentxm/workspace-kernel/sources" {}',
      '/// <reference types="@agentxm/extension-content" />',
    ].join("\n");
    expect([...referencedGuardedPackages(declaration)].sort()).toEqual([
      "@agentxm/extension-content",
      "@agentxm/extension-model",
      "@agentxm/registry-client",
      "@agentxm/workspace-kernel",
    ]);
  });
});

describe("undeclared type dependencies", () => {
  it("reports a reference the emitting manifest does not declare", () => {
    const findings = findUndeclaredTypeDependencies([
      subject({
        declarations: [
          {
            path: "packages/fixture/workspace-sync/dist/src/plan.d.ts",
            text: 'export declare const a: import("@agentxm/registry-client").RegistryProblem;',
          },
        ],
      }),
    ]);
    expect(findings.map((finding) => finding.referenced)).toEqual(["@agentxm/registry-client"]);
  });
});
