/**
 * Workspace-root containment for {@link makeWorkspaceReadModel}: the factory
 * fails with `WorkspaceRootEscape` when given a workspace root that escapes
 * the allowed root, and unbounded reads admit roots on different drives.
 */

import { describe, expect, it } from "@effect/vitest";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Option from "effect/Option";
import * as NodePath from "@effect/platform-node/NodePath";
import * as Path from "effect/Path";
import { makeAbsolutePath } from "@agentxm/extension-model/unstable/path-types";
import { validAll } from "../__fixtures__/builder.js";
import { WorkspaceReadModelTest } from "../__fixtures__/test-layer.js";
import { WorkspaceRootEscape } from "../errors.js";
import { makeWorkspaceReadModel, validateWorkspaceReadRoot } from "../service.js";

const WORKSPACE_ROOT = "/test/workspace";
const USER_HOME = "/test/home";

describe("workspace-root escape", () => {
  it.effect(
    "factory fails with WorkspaceRootEscape when workspace root escapes the allowed root",
    () =>
      Effect.gen(function* () {
        const escapingLayer = WorkspaceReadModelTest(validAll(WORKSPACE_ROOT, USER_HOME), {
          allowedRoot: "/different/root",
        });
        const built = makeWorkspaceReadModel("project").pipe(Effect.provide(escapingLayer));
        const exit = yield* Effect.exit(built);
        expect(Exit.isFailure(exit)).toBe(true);
        if (Exit.isFailure(exit)) {
          const failure = Option.getOrThrow(Cause.findErrorOption(exit.cause));
          expect(failure).toBeInstanceOf(WorkspaceRootEscape);
        }
      }),
  );
});

describe("validateWorkspaceReadRoot", () => {
  it.effect("admits a project root and a user home on different drives", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const project = makeAbsolutePath(path, "D:\\work\\project");
      const home = makeAbsolutePath(path, "C:\\Users\\me");
      expect(yield* validateWorkspaceReadRoot(path, project, Option.none())).toBe(project);
      expect(yield* validateWorkspaceReadRoot(path, home, Option.none())).toBe(home);
      const bounded = yield* Effect.exit(
        validateWorkspaceReadRoot(path, home, Option.some(project)),
      );
      expect(Exit.isFailure(bounded)).toBe(true);
    }).pipe(Effect.provide(NodePath.layerWin32)),
  );
});
