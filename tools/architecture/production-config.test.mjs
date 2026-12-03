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
