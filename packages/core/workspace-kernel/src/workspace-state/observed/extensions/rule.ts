/**
 * Rule subject: the canonical subject over `settings.rules`, `axm.lock`
 * `rules` and the canonical-extensions scanner (`type === "rule"`), which
 * enumerates project-authored `rules/<name>/src`, project-acquired
 * `agent_extensions/<family>/<owner>/rules/<name>`, and user-scope packages.
 *
 * Rule projections into native agent files are renderings of an installed
 * rule, not separate materializations, so they are deliberately NOT
 * occurrences and never produce an unmanaged row.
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

export type ObservedRule = ObservedExtension<"rule">;
export type WorkspaceRuleRecord = WorkspaceExtensionRecord<"rule", ObservedRule>;
export type RuleExtensionsApi = CanonicalSubjectApi<"rule", ObservedRule>;

export const makeRuleExtensionsApi = ({
  scope,
  loaders,
  scanners,
}: CanonicalSubjectDeps): Effect.Effect<RuleExtensionsApi> =>
  makeCanonicalSubjectApi("rule", {
    scope,
    loaders,
    observed: canonicalObservations("rule", scope, scanners.canonical),
  });
