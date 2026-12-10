import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { cruise } from "dependency-cruiser";
import { workspaceObservationBoundaries } from "./config.mjs";

test("features cannot install observation ports or retire a read phase independently", async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "axm-observation-boundary-")));
  const state = "packages/core/workspace-kernel/src/workspace-state";
  const feature = "packages/core/workspace-features/src/inspection/query.ts";
  const modules = {
    [feature]: [
      'import "../../../workspace-kernel/src/workspace-state/workspace/read-view.ts";',
      'import "../../../workspace-kernel/src/workspace-state/workspace/observation-read-view.ts";',
      'import "../../../workspace-kernel/src/workspace-state/workspace/read-phase-lifetime.ts";',
    ].join("\n"),
    [`${state}/live.ts`]: 'import "./workspace/read-view.ts";',
    [`${state}/workspace/read-view.ts`]:
      'import "./observation-read-view.ts"; import "./read-phase-lifetime.ts";',
    [`${state}/workspace/documents.ts`]: 'import "./read-phase-lifetime.ts";',
    [`${state}/workspace/observation-read-view.ts`]: "export {};",
    [`${state}/workspace/read-phase-lifetime.ts`]: "export {};",
  };
  try {
    for (const [file, source] of Object.entries(modules)) {
      await mkdir(dirname(join(root, file)), { recursive: true });
      await writeFile(join(root, file), source);
    }
    const result = await cruise(["packages"], {
      baseDir: root,
      validate: true,
      outputType: "json",
      tsPreCompilationDeps: true,
      ruleSet: { forbidden: workspaceObservationBoundaries },
    });
    const { summary } =
      typeof result.output === "string" ? JSON.parse(result.output) : result.output;
    assert.deepEqual(
      summary.violations.map(({ from, rule }) => [from, rule.name]).sort(),
      workspaceObservationBoundaries.map(({ name }) => [feature, name]).sort(),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
