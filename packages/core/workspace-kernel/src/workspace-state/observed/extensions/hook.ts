/**
 * Hook subject: the canonical subject over `settings.hooks`, `axm.lock`
 * `hooks` and the canonical-extensions scanner (`type === "hook"`), which
 * enumerates project-authored `hooks/<name>/src`, project-acquired
 * `agent_extensions/<family>/<owner>/hooks/<name>`, and user-scope packages.
 *
 * The hook installer also writes managed hook groups inside native agent
 * settings files. Those are renderings of an installed hook, not separate
 * materializations, so they are deliberately NOT occurrences and never
 * produce an unmanaged row.
 */

import type * as Effect from "effect/Effect";
import {
  canonicalObservations,
  makeCanonicalSubjectApi,
  type ObservedExtension,
  type CanonicalSubjectApi,
  type CanonicalSubjectDeps,
  type WorkspaceExtensionRecord,
} from "./canonical-subject.js";

export type ObservedHook = ObservedExtension<"hook">;
export type WorkspaceHookRecord = WorkspaceExtensionRecord<"hook", ObservedHook>;
export type HookExtensionsApi = CanonicalSubjectApi<"hook", ObservedHook>;

export const makeHookExtensionsApi = ({
  scope,
  loaders,
  scanners,
}: CanonicalSubjectDeps): Effect.Effect<HookExtensionsApi> =>
  makeCanonicalSubjectApi("hook", {
    scope,
    loaders,
    observed: canonicalObservations("hook", scope, scanners.canonical),
  });
