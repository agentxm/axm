/**
 * Regenerate the catalog-derived extension type enumerations embedded in
 * hand-written Markdown.
 *
 * Adding a row to the extension type table changes every file listed below, so
 * `generate:check` fails on a catalog change that has not been carried into the
 * docs. Regions are narrow on purpose — tables and enumerations only, never
 * whole paragraphs — so the surrounding prose stays hand-written.
 */

// Runs under `bun --conditions=axm-source`, so every workspace package import
// resolves to source and committed docs cannot drift behind stale dist output.

import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { formatGenerated, GenerationFailed, runGeneration } from "./generation.js";
import {
  EXTENSION_TYPE_TABLE,
  extensionTypes,
  type ExtensionType,
} from "@agentxm/extension-model/unstable/extensions/common";
import { EXTENSION_TYPES_BY_ID } from "@agentxm/extension-model/unstable/extension-types";
import { CATALOG_EXTENSION_TYPES } from "@agentxm/extension-model/unstable/extension-types/schema";
import {
  buildRegionBlocks,
  rewriteManagedRegions,
  type TypeEnumerationRow,
} from "./type-enumerations.js";

const TARGET_FILES = [
  "README.md",
  "apps/cli/README.md",
  "apps/cli/help/topics/getting-started.md",
  "apps/cli/help/topics/basic-usage.md",
];

const catalogTypes: ReadonlySet<string> = new Set(CATALOG_EXTENSION_TYPES);

const isCatalogType = (
  type: ExtensionType,
): type is ExtensionType & keyof typeof EXTENSION_TYPES_BY_ID => catalogTypes.has(type);

const rows: ReadonlyArray<TypeEnumerationRow> = extensionTypes.map((type) => {
  const row = EXTENSION_TYPE_TABLE[type];
  const definition = isCatalogType(type) ? EXTENSION_TYPES_BY_ID[type] : undefined;
  return {
    plural: row.plural,
    pluralLabel: row.pluralLabel,
    pluralSentenceLabel: row.pluralSentenceLabel,
    summary: definition?.summary ?? null,
    standard: definition?.standard ?? null,
  };
});

const blocks = buildRegionBlocks(rows);

runGeneration(
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = path.resolve(import.meta.dirname, "../../..");
    let changed = 0;
    for (const relativePath of TARGET_FILES) {
      const filePath = path.join(root, relativePath);
      const source = yield* fs.readFileString(filePath);
      const { content, regions } = yield* Effect.fromResult(rewriteManagedRegions(source, blocks));
      if (regions.length === 0)
        return yield* new GenerationFailed({
          message: `${relativePath} declares no axm:<name> region`,
        });
      const formatted = yield* formatGenerated(filePath, content, "markdown");
      if (formatted !== source) {
        yield* fs.writeFileString(filePath, formatted);
        changed++;
      }
    }
    yield* Console.log(`Generated: extension type enumerations in ${TARGET_FILES.length} files`);
    if (changed > 0) yield* Console.log(`Rewrote: ${changed} file(s)`);
  }),
);
