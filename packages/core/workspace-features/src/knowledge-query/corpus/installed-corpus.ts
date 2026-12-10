import { makeWorkspaceObservation } from "@agentxm/workspace-kernel/operations";
/**
 * The installed Knowledge corpus every discovery operation reads.
 *
 * One entry point: the selected workspace's enabled bundles are read through
 * the projection's selection fact, captured under a stable double read, and
 * indexed into one snapshot. Every operation — resolve, search, query, get,
 * related, status — starts here, so "which corpus did AXM read" has exactly
 * one answer.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import {
  observeWorkspaceExtensionManifest,
  workspaceQuery,
} from "@agentxm/workspace-kernel/workspace-state";

import {
  KnowledgeBundleFqnSchema,
  type KnowledgeBundleFqn,
} from "@agentxm/extension-model/unstable/knowledge";

import { KnowledgeCorpusUnavailable } from "../errors.js";
import { captureKnowledgeIndexBundles } from "../knowledge-capture.js";
import {
  KnowledgeIndex,
  type KnowledgeIndexService,
  type KnowledgeIndexSnapshot,
  type KnowledgeIndexBundleInput,
} from "../knowledge-index.js";
import { selectInstalledCorpusBundles } from "./selected-bundles.js";

/** One captured bundle: its workspace name, published identity, and version. */
interface CapturedInstalledBundle {
  readonly name: string;
  readonly bundle: KnowledgeBundleFqn;
  readonly version: string;
  readonly sourceRoot: string;
}

type InstalledKnowledgeCorpus =
  | {
      readonly outcome: "ready";
      readonly snapshot: KnowledgeIndexSnapshot;
      readonly bundles: ReadonlyArray<CapturedInstalledBundle>;
    }
  | { readonly outcome: "corpus-changing" };

/**
 * Capture the enabled installed corpus and build one live, source-backed
 * index snapshot. A corpus that kept changing under the double read is a
 * reported outcome, not a failure: the caller retries rather than recovers.
 */
const readInstalledKnowledgeCorpus = Effect.fnUntraced(function* (options?: {
  readonly bundle?: string;
}) {
  // Source bytes are independently confirmed even inside a workspace query.
  const selected = yield* selectInstalledCorpusBundles(options?.bundle);
  const prepared = yield* Effect.forEach(
    selected,
    (entry) =>
      Effect.flatMap(
        // The captured manifest; otherwise the manifest is read here.
        Option.match(entry.manifest, {
          onSome: Effect.succeed,
          onNone: () =>
            Effect.map(
              observeWorkspaceExtensionManifest(entry.packageRoot, "knowledge"),
              ({ manifest }) => manifest,
            ),
        }),
        (manifest) =>
          Schema.decodeUnknownEffect(KnowledgeBundleFqnSchema)(
            `${manifest.owner}/knowledge/${manifest.name}`,
          ).pipe(
            Effect.map((bundle): CapturedInstalledBundle => ({
              name: entry.name,
              bundle,
              version: manifest.version,
              sourceRoot: entry.sourceRoot,
            })),
          ),
      ).pipe(
        Effect.mapError(
          (cause) =>
            new KnowledgeCorpusUnavailable({
              reason: "source-unreadable",
              detail: `Failed to read knowledge bundle "${entry.name}" manifest`,
              bundle: entry.name,
              cause,
            }),
        ),
      ),
    { concurrency: 16 },
  );
  const capturedResult = yield* Effect.result(captureKnowledgeIndexBundles(prepared));
  if (Result.isFailure(capturedResult)) {
    if (capturedResult.failure._tag === "KnowledgeCorpusChangingError") {
      return { outcome: "corpus-changing" } satisfies InstalledKnowledgeCorpus;
    }
    return yield* new KnowledgeCorpusUnavailable({
      reason: "source-unreadable",
      detail: "Failed to capture the installed Knowledge corpus",
      cause: capturedResult.failure,
    });
  }
  return { outcome: "ready" as const, inputs: capturedResult.success, bundles: prepared };
});

type CorpusRead = ReturnType<typeof readInstalledKnowledgeCorpus>;
const observeCorpus = makeWorkspaceObservation<
  Effect.Success<CorpusRead>,
  Effect.Error<CorpusRead>
>();

// Index implementations can differ even inside the same workspace query.
const indexObservation = () =>
  makeWorkspaceObservation<
    KnowledgeIndexSnapshot,
    never,
    ReadonlyArray<KnowledgeIndexBundleInput>
  >();
const indexes = new WeakMap<KnowledgeIndexService, ReturnType<typeof indexObservation>>();

export const captureInstalledKnowledgeCorpus = (options?: { readonly bundle?: string }) =>
  workspaceQuery(
    Effect.gen(function* () {
      const index = yield* KnowledgeIndex;
      const corpus = yield* observeCorpus(
        JSON.stringify([options?.bundle]),
        readInstalledKnowledgeCorpus(options),
      );
      if (corpus.outcome === "corpus-changing") return corpus;
      let project = indexes.get(index);
      if (project === undefined) {
        project = indexObservation();
        indexes.set(index, project);
      }
      const snapshot = yield* project(corpus.inputs, index.makeSnapshot(corpus.inputs));
      // Consumers own their byte arrays and may retain them beyond the workspace query.
      return structuredClone({
        outcome: "ready",
        snapshot,
        bundles: corpus.bundles,
      } satisfies InstalledKnowledgeCorpus);
    }),
  );
