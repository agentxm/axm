/**
 * Scenario-test harness for the workspace read-model capability.
 *
 * Each scenario file under `__tests__/scenarios/` consumes this harness:
 *
 * - `runScenario(spec, body)` builds both scopes via
 *   {@link makeWorkspaceReadModel} against the in-memory fixture FS, exposes
 *   them through a thin `ctx.scope(scope)` selector so scenarios can yield
 *   from either scope, and runs `body` with the result.
 *
 * The harness is a leading-underscore module so vitest does not pick it up as
 * a test file.
 */

import * as Effect from "effect/Effect";
import type { WorkspaceReadModelTestOptions } from "./test-layer.js";
import { WorkspaceReadModelTest } from "./test-layer.js";
import type { FixtureSpec, PathEscapeError } from "./builder.js";
import type { WorkspaceRootEscape } from "../errors.js";
import { makeWorkspaceReadModel, type WorkspaceReadModel } from "../service.js";
import type { Scope } from "../types.js";

/**
 * Scenario-side wrapper exposing both scopes through a `scope(scope)`
 * selector. Both scopes are pre-built via {@link makeWorkspaceReadModel} so
 * scenarios can yield from either scope freely. The selector returns a
 * memoized {@link WorkspaceReadModel} per scope.
 */
export interface WorkspaceReadModelScenarioCtx {
  readonly scope: (scope: Scope) => WorkspaceReadModel;
}

/**
 * Default workspace and user-home roots used by scenario specs. Tests may
 * override per-spec by passing different values when constructing a
 * `FixtureSpec`.
 */
export const SCENARIO_WORKSPACE_ROOT = "/scenario/workspace";
export const SCENARIO_USER_HOME = "/scenario/home";

/**
 * Build per-scope read models against the supplied fixture spec, provide them
 * to `body`, and run the resulting effect. Both scopes are constructed
 * eagerly so the body can yield from either scope without re-running the
 * factory.
 *
 * The body's `E` channel is preserved through to the harness's return type
 * so scenario tests can `yield*` source-backed cells (which fail with
 * `SettingsReadError` / `LockfileReadError`) directly without wrapping every
 * call site in `Effect.result`.
 */
export const runScenario = <A, E = never>(
  spec: FixtureSpec,
  body: (ctx: WorkspaceReadModelScenarioCtx) => Effect.Effect<A, E>,
  options?: WorkspaceReadModelTestOptions,
): Effect.Effect<A, E | WorkspaceRootEscape | PathEscapeError> =>
  Effect.gen(function* () {
    const project = yield* makeWorkspaceReadModel("project");
    const user = yield* makeWorkspaceReadModel("user");
    const ctx: WorkspaceReadModelScenarioCtx = {
      scope: (scope) => (scope === "project" ? project : user),
    };
    return yield* body(ctx);
  }).pipe(Effect.provide(WorkspaceReadModelTest(spec, options)));
