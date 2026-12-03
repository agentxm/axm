import assert from "node:assert/strict";
import { mkdtemp, mkdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { cruise } from "dependency-cruiser";
import { sliceFolder } from "./config.mjs";

const kernel = "packages/core/workspace-kernel/src";

// Cruises a synthetic tree with the folder rule check.mjs applies, so the
// production regex itself decides which folder cycles count.
async function sliceCycles(files) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "axm-slice-cycles-")));
  try {
    for (const [path, source] of Object.entries(files)) {
      await mkdir(dirname(join(root, path)), { recursive: true });
      await writeFile(join(root, path), source);
    }
    const result = await cruise(["packages"], {
      baseDir: root,
      outputType: "json",
      validate: true,
      tsPreCompilationDeps: true,
      ruleSet: {
        forbidden: [
          {
            name: "no-slice-cycles",
            severity: "error",
            scope: "folder",
            from: { path: sliceFolder },
            to: { path: sliceFolder, circular: true },
          },
        ],
      },
    });
    const report = typeof result.output === "string" ? JSON.parse(result.output) : result.output;
    return report.summary.violations.map(({ from, to }) => `${from} -> ${to}`).sort();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("a cycle between slices through their entry files is reported", async () => {
  assert.deepEqual(
    await sliceCycles({
      [`${kernel}/planning/index.ts`]:
        'import { r } from "../resolution/index.ts"; export const p = r;',
      [`${kernel}/planning/x.ts`]: "export const x = 1;",
      [`${kernel}/resolution/index.ts`]:
        'import { x } from "../planning/x.ts"; export const r = x;',
    }),
    [`${kernel}/planning -> ${kernel}/resolution`, `${kernel}/resolution -> ${kernel}/planning`],
  );
});
