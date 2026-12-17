/**
 * Pack member resolution from already accepted state.
 *
 * Recovering an accepted Pack must not re-select its members: every member
 * ref comes from the accepted resolution recorded for that member's
 * configured name. A member without a row falls through to first resolution
 * under the Pack source authority and effective constraints. That is resolution authority, so the resolver is built here and
 * the application only chooses when to use it.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import { formatFqn } from "@agentxm/extension-model/unstable/extensions";
import type * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import type * as Path from "effect/Path";
import type * as Scope from "effect/Scope";

import {
  acceptedLockedResolutionRef,
  DesiredStateReader,
  LockfileReader,
  SettingsReader,
  WorkspaceLocation,
} from "../workspace-state/index.js";
import type { AcceptedCanonicalRefError } from "../workspace-state/index.js";

import { AcceptedPackMemberIncompatible, type ExtensionResolutionFailed } from "./errors.js";
import { acceptedConfiguredResolution } from "./accepted-configured-entry.js";
import { SourceHostProviders, type SourceResolutionFailure } from "../sources/index.js";
import type { PackDependencyRefResolver } from "./pack-dependency-resolution.js";
import type { ReleaseAgeEvaluation } from "@agentxm/extension-model/unstable/extensions/release-age";
import {
  decodeVersionRangeSync,
  versionSatisfiesRequest,
} from "@agentxm/extension-model/unstable/version-constraints";
import { settleRegistryResolution } from "./configured-entry-resolution.js";
import { requireAcceptedRegistryContent } from "./accepted-registry-content.js";

/**
 * Resolve every Pack member from the accepted resolution recorded for its
 * configured name, allowing normal first resolution when a member has none.
 */
export const acceptedPackDependencyResolver =
  (
    reinstallEvaluation?: ReleaseAgeEvaluation,
  ): PackDependencyRefResolver<
    | AcceptedCanonicalRefError
    | ExtensionResolutionFailed
    | AcceptedPackMemberIncompatible
    | SourceResolutionFailure,
    | WorkspaceLocation
    | SettingsReader
    | LockfileReader
    | DesiredStateReader
    | SourceHostProviders
    | Scope.Scope
    | FileSystem.FileSystem
    | Path.Path
  > =>
  ({ type, name, owner, constraint, root }) =>
    Effect.gen(function* () {
      // Preserve the typed Pack mismatch so graph selection can report every
      // contributor and the explicit update route before attempting restoration.
      const locked = yield* acceptedLockedResolutionRef({ type, name });
      if (Option.isSome(locked)) {
        const candidate = locked.value;
        if (
          candidate.refType === "registry" &&
          candidate.type === type &&
          candidate.owner === owner &&
          candidate.name === name &&
          !versionSatisfiesRequest(candidate.version, constraint)
        ) {
          return yield* new AcceptedPackMemberIncompatible({
            type,
            name,
            dependencyTarget: formatFqn({ owner, type, name }),
            acceptedVersion: candidate.version,
            constraint,
          });
        }
        if (reinstallEvaluation !== undefined && candidate.refType === "registry") {
          const resolution = yield* (yield* SourceHostProviders).resolveNamedRegistry(
            candidate.source,
            {
              name: candidate.name,
              type,
              owner,
              versionRange: Option.some(decodeVersionRangeSync(candidate.version)),
              releaseAgeEvaluation: reinstallEvaluation,
              accepted: {
                version: candidate.version,
                publisherBindingId: candidate.publisherBindingId,
              },
            },
          );
          const selected = yield* settleRegistryResolution(
            {
              ...resolution,
              versionRange: Option.some(decodeVersionRangeSync(constraint)),
              acceptedVersion: candidate.version,
            },
            root,
          );
          return Option.some({
            ...selected,
            ref: yield* requireAcceptedRegistryContent(candidate, selected.ref),
          });
        }
      }
      return yield* acceptedConfiguredResolution({ type, name });
    });
