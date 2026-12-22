/**
 * The owner every authored extension is created under.
 *
 * The selected workspace scope is the only silent source. An explicitly
 * requested owner must match a configured one, and establishes ownership when
 * the scope configures none. When neither is present the refusal names the
 * owners the person could have meant rather than resolving one for them:
 * creating under an owner the scope does not record leaves the workspace
 * failing its own desired-state invariant.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";

import type { Handle } from "@agentxm/extension-model/unstable/extensions";
import {
  SettingsReader,
  SettingsWriter,
  WorkspaceLocation,
  type WorkspaceLocationService,
  type WorkspaceLayout,
  type WorkspaceSettingsMutationFailure,
  type WorkspaceSettingsReadFailure,
} from "@agentxm/workspace-kernel/workspace-state";

import { AuthoringOwnerMismatch, AuthoringOwnerRequired } from "./errors.js";
import { normalizeScaffoldOwner } from "./scaffold-name.js";

/** The `axm <type> new <name>` invocation named in an ownership refusal. */
export interface AuthoringTarget {
  /** Subject named in the refusal, e.g. `skill`. */
  readonly subject: string;
  /** Command route named in the recovery action, e.g. `skills new`. */
  readonly command: string;
  /** Name being created, so the recovery action is a runnable command. */
  readonly name: string;
}

export interface AuthoringOwner {
  /** The owner the new extension and its workspace declaration carry. */
  readonly owner: Handle;
  /**
   * Record `owner` in the selected scope's settings, or `Effect.void` when
   * the scope already names it. It runs inside the authoring transaction, so
   * establishment is atomic with the desired-state entry and absent from
   * preview.
   */
  readonly establish: Effect.Effect<void, WorkspaceSettingsMutationFailure>;
}

/** The settings file that records ownership, relative to the workspace root. */
export const settingsRelativePath = (
  path: Path.Path,
  location: WorkspaceLocationService,
  layout: WorkspaceLayout,
): string => path.relative(location.baseDir, layout.settingsPath);

/**
 * Resolve the owner an authoring command creates under, or refuse with the
 * facts that make the refusal recoverable.
 */
export const resolveAuthoringOwner = (
  target: AuthoringTarget,
  explicit: Option.Option<string>,
): Effect.Effect<
  AuthoringOwner,
  AuthoringOwnerRequired | AuthoringOwnerMismatch | WorkspaceSettingsReadFailure,
  WorkspaceLocation | SettingsReader | SettingsWriter | Path.Path
> =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const settings = yield* SettingsReader;
    const settingsWriter = yield* SettingsWriter;
    const layout = yield* Ref.get(location.layout);
    const path = yield* Path.Path;
    const configured = layout.owner;

    if (Option.isNone(explicit)) {
      if (configured === undefined) {
        return yield* new AuthoringOwnerRequired({
          subject: target.subject,
          command: target.command,
          name: target.name,
          candidates: Option.toArray(yield* settings.owner),
          settingsPath: settingsRelativePath(path, location, layout),
        });
      }
      return { owner: configured, establish: Effect.void };
    }

    const requested = normalizeScaffoldOwner(explicit.value);
    if (configured === undefined) {
      return {
        owner: requested,
        establish: settingsWriter.setOwner(requested).pipe(Effect.asVoid),
      };
    }
    if (configured !== requested) {
      return yield* new AuthoringOwnerMismatch({ requested, configured });
    }
    return { owner: requested, establish: Effect.void };
  });

/**
 * Require an already-authored extension's identity to agree with the selected
 * workspace. Fork, adopt, and native import carry an owner in the identity
 * they were given, so they confirm rather than resolve.
 */
export const requireAuthoredOwner = (
  owner: Handle,
  target: Pick<AuthoringTarget, "subject" | "command">,
): Effect.Effect<
  void,
  AuthoringOwnerRequired | AuthoringOwnerMismatch,
  WorkspaceLocation | Path.Path
> =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const layout = yield* Ref.get(location.layout);
    const path = yield* Path.Path;
    const configured = layout.owner;
    if (configured === undefined) {
      return yield* new AuthoringOwnerRequired({
        subject: target.subject,
        command: target.command,
        name: owner,
        candidates: [owner],
        settingsPath: settingsRelativePath(path, location, layout),
      });
    }
    if (configured !== owner) {
      return yield* new AuthoringOwnerMismatch({ requested: owner, configured });
    }
  });
