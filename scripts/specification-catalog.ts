/**
 * Generate and validate the specification catalog.
 *
 * Usage:
 *   bun specification-catalog.ts            # validate metadata, write specifications/catalog.md
 *   bun specification-catalog.ts --check    # validate metadata and catalog freshness only
 *
 * Specifications are discovered in every authored project through the Nx
 * project graph; nothing here executes a test file.
 */

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as FileSystem from "effect/FileSystem";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import { VerificationFailed } from "./verification-process.js";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { collectCatalog, formatIssue, renderCatalogMarkdown } from "./specification-catalog-lib.js";
import {
  discoverExecutionBindings,
  discoverSpecifications,
  readWorkspace,
} from "./workspace-discovery.js";

const scriptsRoot = fileURLToPath(new URL(".", import.meta.url));
const repoRoot = path.resolve(scriptsRoot, "..");
const catalogPath = path.join(repoRoot, "specifications", "catalog.md");
const checkOnly = process.argv.includes("--check");

const generate = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const workspace = yield* readWorkspace;
  const catalog = yield* Effect.try({
    try: () => {
      const discovered = discoverSpecifications(workspace);
      const bindings = discoverExecutionBindings(workspace);
      return collectCatalog({
        repoRoot,
        specifications: discovered.specifications.map((entry) => entry.specification),
        executionBindings: bindings.bindings,
        issues: [...discovered.issues, ...bindings.issues],
      });
    },
    catch: (cause) =>
      new VerificationFailed({ detail: "Cannot discover the specification catalog.", cause }),
  });
  const errors = catalog.issues.filter((issue) => issue.severity === "error");
  const warnings = catalog.issues.filter((issue) => issue.severity === "warning");

  for (const warning of warnings) {
    yield* Console.error(formatIssue(warning));
  }
  if (errors.length > 0) {
    for (const error of errors) {
      yield* Console.error(formatIssue(error));
    }
    return yield* new VerificationFailed({
      detail: `Specification catalog validation failed with ${errors.length} error(s).`,
    });
  }

  const rendered = renderCatalogMarkdown(catalog);

  if (checkOnly) {
    const existing = (yield* fs.exists(catalogPath)) ? yield* fs.readFileString(catalogPath) : "";
    if (existing !== rendered) {
      return yield* new VerificationFailed({
        detail:
          "specifications/catalog.md is stale. Run `pnpm run generate` and commit the result.",
      });
    }
    return yield* Console.log(
      `Specification catalog is fresh: ${catalog.specifications.length} specification(s), ${catalog.productGoals.length} product goal(s).`,
    );
  }

  yield* fs.writeFileString(catalogPath, rendered);
  yield* Console.log(
    `Wrote specifications/catalog.md: ${catalog.specifications.length} specification(s), ${catalog.productGoals.length} product goal(s), ${catalog.executionBindings.length} execution binding(s).`,
  );
});
NodeRuntime.runMain(generate.pipe(Effect.provide(NodeFileSystem.layer)));
