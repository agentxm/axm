import * as Effect from "effect/Effect";

import { NativeWriteAuthority, prepareNativeParentDirectories } from "../agent-adapters/index.js";
import { retireWorkspacePathIfPresent } from "../settlement/index.js";
import { PackageMaterializationFailed } from "./errors.js";

const parentUnit = (physicalPath: string) =>
  JSON.stringify(["canonical-parent-directories", physicalPath]);

/** The acquisition supplies this capability only for a proved new identity. */
export const prepareCanonicalParents = (args: {
  readonly canonicalPath: string;
  readonly eligible: boolean;
}) =>
  Effect.gen(function* () {
    const authority = yield* NativeWriteAuthority;
    return yield* prepareNativeParentDirectories(authority, {
      path: args.canonicalPath,
      unit: parentUnit,
      eligible: args.eligible,
    });
  }).pipe(
    // Publication must complete before the directory receipt gains authority.
    Effect.map((record) =>
      record.pipe(
        Effect.mapError(
          (cause) =>
            new PackageMaterializationFailed({
              path: args.canonicalPath,
              step: "record-parent-creation",
              cause,
            }),
        ),
      ),
    ),
    Effect.mapError(
      (cause) =>
        new PackageMaterializationFailed({
          path: args.canonicalPath,
          step: "prepare-parent",
          cause,
        }),
    ),
  );

/** The caller must have proved exact accepted ownership of the canonical tree. */
export const retireCanonicalDirectory = (canonicalPath: string) =>
  Effect.gen(function* () {
    const authority = yield* NativeWriteAuthority;
    const entryPath = yield* retireWorkspacePathIfPresent(canonicalPath);
    yield* authority.retireCreatedDirectories({
      path: canonicalPath,
      unit: parentUnit(entryPath),
    });
  }).pipe(
    Effect.mapError(
      (cause) => new PackageMaterializationFailed({ path: canonicalPath, step: "retire", cause }),
    ),
  );
