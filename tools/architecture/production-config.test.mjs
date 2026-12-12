import assert from "node:assert/strict";
import { resolve } from "node:path";
import { test } from "node:test";
import { ESLint } from "eslint";

const root = resolve(import.meta.dirname, "../..");
const eslint = new ESLint({ cwd: root });

const reports = async (code, filePath, rule) => {
  const [result] = await eslint.lintText(code, { filePath });
  assert.equal(result.fatalErrorCount, 0, JSON.stringify(result.messages));
  assert.ok(
    result.messages.some(
      ({ ruleId, message }) => ruleId === rule.id && message.includes(rule.text ?? ""),
    ),
    JSON.stringify(result.messages),
  );
};
const dependencies = { id: "boundaries/dependencies" };
const fileSystemImport = 'import * as FileSystem from "effect/FileSystem"; export { FileSystem };';

for (const [kind, other] of [
  ["skills", "subagents"],
  ["subagents", "skills"],
]) {
  for (const [name, code] of [
    ["application cannot acquire source content", fileSystemImport],
    [
      "application cannot use its sibling consumer",
      `export * from "../../../${other}/lifecycle/application/installation.js";`,
    ],
  ]) {
    test(`${kind} ${name}`, async () => {
      await reports(
        code,
        `packages/core/extension-kinds/src/${kind}/lifecycle/application/installation.ts`,
        dependencies,
      );
    });
  }
}

test("workspace-state desired documents cannot import the observed read model", async () => {
  await reports(
    'export { makeScopedStateApi } from "../../observed/state.js";',
    "packages/core/workspace-kernel/src/workspace-state/desired/settings/settings.ts",
    { id: "boundaries/dependencies", text: "never imports observed/" },
  );
});

test("self-update adapters cannot reach private generic host files", async () => {
  await reports(
    'import { writeFileAtomic } from "../../../../../../../generic/host-primitives/src/atomic-write.js"; export { writeFileAtomic };',
    "packages/supporting/cli-maintenance/src/self-update/adapters/native/install-meta/install-meta.ts",
    dependencies,
  );
});

test("self-update application cannot acquire generic host adapters beside its work-observation port", async () => {
  await reports(
    'import { writeFileAtomic } from "@agentxm/host-primitives"; export { writeFileAtomic };',
    "packages/supporting/cli-maintenance/src/self-update/application/startup-check.ts",
    dependencies,
  );
});

test("the composed root config rejects filesystem barrel imports in published policy", async () => {
  await reports(
    'import { FileSystem } from "effect"; export { FileSystem };',
    "packages/core/extension-model/src/unstable/version-constraints/version-selection.ts",
    { id: "no-restricted-imports" },
  );
});

test("official-skill domain policy cannot acquire candidate bytes", async () => {
  await reports(
    fileSystemImport,
    "packages/supporting/cli-maintenance/src/official-skill/domain/policy.ts",
    dependencies,
  );
});

test("a feature cannot obtain raw settlement authority through an aliased value import", async () => {
  await reports(
    'import { WorkspaceTransactionScope as Raw } from "@agentxm/workspace-kernel/settlement"; export { Raw };',
    "packages/core/workspace-features/src/configuration/hooks/configure-hook.ts",
    { id: "axm-policy/settlement-authority" },
  );
});

test("reconciliation cannot take admission through a relative kernel import", async () => {
  await reports(
    'import { acquireWorkspaceTransition } from "../settlement/index.js"; export { acquireWorkspaceTransition };',
    "packages/core/workspace-kernel/src/reconciliation/closure.ts",
    { id: "axm-policy/settlement-authority" },
  );
});

for (const importer of [
  "apps/cli/src/root/view/handler.ts",
  "packages/core/extension-kinds/src/mcp-connections/lifecycle/install/plan.ts",
  "packages/core/workspace-features/src/linting/catalog/workspace-read-model/lint-workspace.ts",
]) {
  test(`${importer} acquires its selected workspace readers through execution`, async () => {
    await reports(
      'import { makeWorkspaceReadModel as makeModel } from "@agentxm/workspace-kernel/workspace-state"; export { makeModel };',
      importer,
      { id: "axm-policy/observation-model" },
    );
    const [ordinary] = await eslint.lintText(
      'import { workspaceQuery } from "@agentxm/workspace-kernel/workspace-state"; export { workspaceQuery };',
      { filePath: importer },
    );
    assert.equal(ordinary.fatalErrorCount, 0, JSON.stringify(ordinary.messages));
    assert.ok(ordinary.messages.every(({ ruleId }) => ruleId !== "axm-policy/observation-model"));
  });
}

for (const [name, module, rule] of [
  ["makeWorkspaceReadModel", "@agentxm/workspace-kernel/workspace-state", "observation-model"],
  ["WorkspaceReadModelConfig", "@agentxm/workspace-kernel/workspace-state", "observation-model"],
  ["verifyWorkspaceRead", "@agentxm/workspace-kernel/workspace-state", "observation-authority"],
  [
    "withLiveWorkspaceObservations",
    "@agentxm/workspace-kernel/workspace-state",
    "observation-authority",
  ],
  [
    "readWorkspaceSourceBytes",
    "@agentxm/workspace-kernel/workspace-state",
    "independent-source-read",
  ],
  ["independentWorkspaceReads", "./workspace-operations.js", "phase-lifetime"],
  ["CurrentWorkspaceReadPhase", "./read-phase.js", "phase-lifetime"],
  [
    "makeWorkspaceObservationPrerequisite",
    "@agentxm/workspace-kernel/workspace-state",
    "observation-prerequisite",
  ],
  ["NativeRootCaptureTiming", "@agentxm/workspace-kernel/locations/live", "native-root-selection"],
  [
    "prepareNativeAuthorityRoots",
    "../locations/native-authority-roots.js",
    "native-root-selection",
  ],
  ["selectedWorkspaceNativeRoots", "@agentxm/workspace-kernel/settlement", "native-root-selection"],
  ["selectedWorkspaceNativeRoots", "../settlement/scope.js", "native-root-selection"],
  ["withPreparationResources", "./workspace-operations.js", "preparation-resource"],
  ["makePreparationResource", "@agentxm/workspace-kernel/workspace-state", "preparation-resource"],
  ["makeInitializedDocuments", "./initialized-documents.js", "observation-bootstrap"],
  ["initializedDocuments", "./initialized-documents.js", "observation-bootstrap"],
  ["initializedSettings", "./initialized-documents.js", "observation-bootstrap"],
  [
    "withPublishedPackageReads",
    "@agentxm/workspace-kernel/workspace-state",
    "published-package-selection",
  ],
  [
    "selectPublishedPackage",
    "@agentxm/workspace-kernel/workspace-state",
    "published-package-selection",
  ],
  ["readPublishedPackageDirectory", "./transaction-file-reads.js", "published-package-selection"],
  [
    "withHeldWorkspaceDocuments",
    "@agentxm/workspace-kernel/locations",
    "workspace-transition-documents",
  ],
  ["selectedFileTextMatches", "@agentxm/workspace-kernel/locations", "admitted-file-authority"],
  ["admittedFileContent", "@agentxm/workspace-kernel/locations", "admitted-file-authority"],
  [
    "withTransactionObservations",
    "./transaction-observations.js",
    "transaction-observation-lifetime",
  ],
  ["withWorkspaceDirectoryReads", "./directory-listings.js", "directory-read-lifetime"],
  ["withWorkspaceDirectoryReads", "@agentxm/workspace-kernel/locations", "directory-read-lifetime"],
  ["makeTransactionObservationTable", "./transaction-observations.js", "admitted-file-authority"],
  ["ReadableFileVersions", "@agentxm/workspace-kernel/locations", "observation-bootstrap"],
  ["ReadableFileVersionsLive", "@agentxm/workspace-kernel/locations/live", "observation-bootstrap"],
  ["makeReadCellTable", "@agentxm/workspace-kernel/operations", "observation-storage"],
  ["makeContentEvidence", "./verified-file-reads.js", "content-confirmation"],
  ["makeVerifiedFileReader", "./verified-file-reads.js", "content-confirmation"],
  ["withContentRequest", "./verified-file-reads.js", "content-confirmation"],
  ["CurrentContentSyntax", "@agentxm/extension-content", "phase-lifetime"],
  ["CurrentContentRequest", "./verified-file-reads.js", "phase-lifetime"],
  ["CurrentObservationScope", "../../operations/observation-cell.js", "phase-lifetime"],
  ["LiveWorkspaceValues", "../../operations/observation-cell.js", "phase-lifetime"],
]) {
  test(`an ordinary feature cannot acquire ${name} under a local alias`, async () => {
    await reports(
      `import { ${name} as port } from "${module}"; export { port };`,
      "packages/core/workspace-features/src/inspection/inventory-document.ts",
      { id: `axm-policy/${rule}` },
    );
  });
}
