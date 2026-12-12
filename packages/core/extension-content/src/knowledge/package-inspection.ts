import * as Effect from "effect/Effect";
import * as Path from "effect/Path";

import {
  KNOWLEDGE_SOURCE_DIR,
  type KnowledgeManifest,
} from "@agentxm/extension-model/unstable/knowledge/manifest-schema";
import { readExtensionManifest } from "../packaging/manifest-file.js";
import {
  inspectKnowledgeBundle,
  knowledgeDiagnostic,
  type KnowledgeDiagnostic,
  type KnowledgeInspection,
} from "./okf.js";
import { manifestFilenameForType } from "@agentxm/extension-model/unstable/extensions/common";

const missingManifestDescription = (): KnowledgeDiagnostic =>
  knowledgeDiagnostic({
    code: "missing-manifest-description",
    relativePath: manifestFilenameForType("knowledge"),
    message: `${manifestFilenameForType("knowledge")} should include a concise bundle description for discovery.`,
  });

interface KnowledgePackageReadOptions {
  /**
   * The manifest text the caller has just read from exactly the manifest
   * path, decoded in place of reading the file again.
   */
  readonly manifestText?: string | undefined;
}

/**
 * Read and decode one Knowledge package manifest without inspecting its bundle body. Invalid
 * or unreadable manifests fail with ManifestError.
 *
 * @example
 * ```ts
 * import { readKnowledgePackageManifest } from "@agentxm/extension-content/knowledge"
 *
 * readKnowledgePackageManifest("./guide")
 * ```
 */
export const readKnowledgePackageManifest = Effect.fnUntraced(function* (
  packageRoot: string,
  options?: KnowledgePackageReadOptions,
) {
  const path = yield* Path.Path;
  const { manifest } = yield* readExtensionManifest(packageRoot, "knowledge", {
    text: options?.manifestText,
  });
  const sourceRoot = path.join(packageRoot, KNOWLEDGE_SOURCE_DIR);
  return { sourceRoot, manifest };
});

/**
 * Inspect one complete Knowledge package whose manifest the caller already
 * decoded from `packageRoot`, including manifest-level profile diagnostics. Bundle I/O
 * failures propagate.
 *
 * @example
 * ```ts
 * import { inspectKnowledgePackageWithManifest } from "@agentxm/extension-content/knowledge"
 *
 * import type { KnowledgeManifest } from "@agentxm/extension-model/unstable/knowledge/manifest-schema"
 * const inspect = (manifest: KnowledgeManifest) => inspectKnowledgePackageWithManifest("./guide", manifest)
 * ```
 */
export const inspectKnowledgePackageWithManifest = Effect.fnUntraced(function* (
  packageRoot: string,
  manifest: KnowledgeManifest,
) {
  const path = yield* Path.Path;
  const sourceRoot = path.join(packageRoot, KNOWLEDGE_SOURCE_DIR);
  const inspected = yield* inspectKnowledgeBundle(sourceRoot);
  return describeKnowledgePackage(sourceRoot, manifest, inspected);
});

/**
 * Apply manifest-level diagnostics to an independently observed bundle body.
 *
 * @example
 * ```ts
 * import { describeKnowledgePackage, type KnowledgeInspection } from "@agentxm/extension-content/knowledge"
 *
 * import type { KnowledgeManifest } from "@agentxm/extension-model/unstable/knowledge/manifest-schema"
 * const describe = (manifest: KnowledgeManifest, inspection: KnowledgeInspection) =>
 *   describeKnowledgePackage("guide/src", manifest, inspection)
 * ```
 */
export const describeKnowledgePackage = (
  sourceRoot: string,
  manifest: KnowledgeManifest,
  inspected: KnowledgeInspection,
) => {
  const inspection: KnowledgeInspection = {
    ...inspected,
    diagnostics:
      manifest.description?.trim().length === 0 || manifest.description === undefined
        ? [missingManifestDescription(), ...inspected.diagnostics]
        : inspected.diagnostics,
  };
  return { name: manifest.name, sourceRoot, manifest, inspection };
};

/**
 * Inspect one complete Knowledge package, including manifest-level profile diagnostics.
 * Manifest errors and filesystem failures propagate.
 *
 * @example
 * ```ts
 * import { inspectKnowledgePackage } from "@agentxm/extension-content/knowledge"
 *
 * inspectKnowledgePackage("./guide")
 * ```
 */
export const inspectKnowledgePackage = Effect.fnUntraced(function* (
  packageRoot: string,
  options?: KnowledgePackageReadOptions,
) {
  const { manifest } = yield* readKnowledgePackageManifest(packageRoot, options);
  return yield* inspectKnowledgePackageWithManifest(packageRoot, manifest);
});
