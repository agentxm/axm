import { freezeWorkspaceValue } from "../../../desired/freeze-value.js";
import { withWork } from "@agentxm/host-primitives/work-observation";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import { configuredAuthoredDirectory } from "../../layout.js";
import { computePackPathsForLayout } from "../../pack-paths.js";
import {
  decodePackManifestDocument,
  PackManifests,
  type PackManifestObservation,
} from "../../pack-manifests.js";
import { manifestFilenameForType } from "@agentxm/extension-model/unstable/extensions/common";
import * as Option from "effect/Option";
import { currentWorkspaceReadPhase } from "../../read-phase.js";
import { makeWorkspaceObservation } from "../../../../operations/index.js";

export const FilesystemPackManifests = Layer.effect(
  PackManifests,
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const observe = makeWorkspaceObservation<PackManifestObservation, never>("documents");
    return PackManifests.of({
      locate: ({ owner, name, relativeTo, workspace }) => {
        const directory =
          "layout" in workspace
            ? computePackPathsForLayout(
                path.join,
                workspace.layout,
                { refType: "workspace", owner },
                name,
              ).canonicalPath
            : path.join(
                workspace.baseDir,
                configuredAuthoredDirectory(workspace.settings, "pack"),
                name,
              );
        const manifestPath = path.join(directory, manifestFilenameForType("pack"));
        return {
          path: manifestPath,
          relativePath: path.relative(relativeTo, manifestPath),
          // Not found is absence; every other failure is an I/O fact that
          // proves nothing about the document, and is reported as such.
          manifest: Effect.gen(function* () {
            const supplied = yield* Effect.serviceOption(FileSystem.FileSystem);
            const phase = yield* currentWorkspaceReadPhase;
            const port = Option.getOrUndefined(supplied) ?? phase?.fileSystem ?? fs;
            const read = port.readFileString(manifestPath).pipe(
              Effect.matchEffect({
                onSuccess: (text) =>
                  decodePackManifestDocument(text, manifestPath).pipe((effect) =>
                    withWork("axm.parse.manifest", effect, {
                      attributes: { "axm.manifest.kind": "pack", "axm.work.count": 1 },
                    }),
                  ),
                onFailure: (error) =>
                  Effect.succeed<PackManifestObservation>(
                    error.reason._tag === "NotFound"
                      ? { status: "absent" }
                      : { status: "unreadable", reason: error.reason._tag },
                  ),
              }),
              Effect.map(freezeWorkspaceValue),
              (effect) =>
                withWork("axm.observation.pack-document", effect, {
                  attributes: { "axm.work.count": 1 },
                }),
            );
            return yield* observe(manifestPath, read);
          }).pipe((effect) =>
            withWork("axm.observation.pack-reuse", effect, {
              attributes: { "axm.work.requested": 1 },
            }),
          ),
        };
      },
    });
  }),
);
