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

describe("native directory demand", () => {
  it.effect(
    "selected Subagent and Skill inventories share their native readers with a combined agent report",
    () => {
      const directories: string[] = [];
      const subagentDirectory = WORKSPACE_ROOT + "/.claude/agents";
      const skillDirectory = WORKSPACE_ROOT + "/.claude/skills";
      const count = (directory: string) => directories.filter((path) => path === directory).length;
      const live = WorkspaceReadModelTest(
        {
          workspaceRoot: WORKSPACE_ROOT,
          userHome: USER_HOME,
          project: {
            agentDirs: {
              "claude-code": {
                "agents/planner.md": "You plan.",
                "skills/review/SKILL.md": "# Review",
              },
            },
          },
        },
        {
          wrapFileSystem: (fs) => ({
            ...fs,
            readDirectory: (path, options) =>
              Effect.suspend(() => {
                directories.push(path);
                return fs.readDirectory(path, options);
              }),
          }),
        },
      );
      return Effect.gen(function* () {
        const model = yield* makeWorkspaceReadModel("project");
        const subagents = yield* model.subagents.observed;
        expect(subagents.some((entry) => entry.key.name === "planner")).toBe(true);
        expect(count(skillDirectory)).toBe(0);
        const subagentReads = count(subagentDirectory);
        expect(subagentReads).toBeGreaterThan(0);
        const skills = yield* model.skills.observed;
        expect(skills.some((entry) => entry.key.name === "review")).toBe(true);
        const skillReads = count(skillDirectory);
        expect(skillReads).toBeGreaterThan(0);
        const observed = yield* model.agents.observed("claude-code");
        expect(
          Option.isSome(observed) && observed.value.agentDirOccurrences.map((item) => item.name),
        ).toEqual(expect.arrayContaining(["planner", "review"]));
        expect([count(subagentDirectory), count(skillDirectory)]).toEqual([
          subagentReads,
          skillReads,
        ]);
      }).pipe(Effect.provide(live));
    },
  );
});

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
