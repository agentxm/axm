import path from "node:path";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ConfigProvider from "effect/ConfigProvider";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import { it, expect } from "@effect/vitest";
import { vi } from "vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import {
  workspaceQuery,
  verifyWorkspaceRead,
  workspaceScopeState,
  workspaceScopeModel,
} from "@agentxm/workspace-kernel/workspace-state";
import { lintProjectWithHome, lintServices } from "../test-helpers.js";
import {
  CLAUDE_CODE_SKILLS_DIR,
  isolatedLintRules,
  makeOfficialAxmSkillWorkspace,
} from "../testing.js";

it.effect(
  "normal and strict lint reuse the selected and user documents while a changed home and fresh verification read their own bytes",
  () =>
    Effect.gen(function* () {
      const project = makeOfficialAxmSkillWorkspace("official-compatible", {
        settings: {
          lint: { rules: isolatedLintRules("workspace/skills-artifacts-correct", "warn") },
        },
      });
      yield* Effect.addFinalizer(() => Effect.sync(project.cleanup));
      project.remove(`${CLAUDE_CODE_SKILLS_DIR}/axm`);
      const user = path.join(project.root, "user-home");
      const another = path.join(project.root, "alternate-home");
      const userDirectory = path.join(user, ".axm", "workspace");
      const anotherDirectory = path.join(another, ".axm", "workspace");
      const settings = project.readFile("axm.json");
      const lock = "# project workspace\nversion = 1\n";
      project.writeFile("axm.lock", lock);
      const userSettings = JSON.stringify({ owner: "@user-identity", agents: [] });
      const otherSettings = JSON.stringify({ owner: "@other-identity", agents: [] });
      const userLock = "# user workspace\nversion = 1\n";
      const files = [
        path.join(project.root, "axm.json"),
        path.join(project.root, "axm.lock"),
        path.join(userDirectory, "axm.json"),
        path.join(userDirectory, "axm.lock"),
        path.join(anotherDirectory, "axm.json"),
      ];
      const texts = [settings, lock, userSettings, userLock, otherSettings];
      project.writeFile("user-home/.axm/workspace/axm.json", userSettings);
      project.writeFile("user-home/.axm/workspace/axm.lock", userLock);
      project.writeFile("alternate-home/.axm/workspace/axm.json", otherSettings);
      const reads = new Map<string, number>();
      const parses = new Map<string, number>();
      const count = (counts: Map<string, number>, value: string) =>
        counts.set(value, (counts.get(value) ?? 0) + 1);
      const physical = (file: string) => {
        if (files.includes(file)) count(reads, file);
      };
      const host = yield* FileSystem.FileSystem;
      const recorder: FileSystem.FileSystem = {
        ...host,
        readFile: (file) =>
          Effect.suspend(() => {
            physical(file);
            return host.readFile(file);
          }),
        readFileString: (file, encoding) =>
          Effect.suspend(() => {
            physical(file);
            return host.readFileString(file, encoding);
          }),
      };
      // The JSON grammar consumes the whole input. The pinned TOML lexer's cursor visits
      // code point zero exactly once per parse. Neither probe observes product spans or caches.
      const json = JSON.parse;
      const jsonProbe = vi.spyOn(JSON, "parse").mockImplementation((source, reviver) => {
        if (texts.includes(source)) count(parses, source);
        return json(source, reviver);
      });
      const codePoint = String.prototype.codePointAt;
      const tomlProbe = vi.spyOn(String.prototype, "codePointAt").mockImplementation(function (
        this: string,
        index: number,
      ) {
        if (index === 0 && (this === lock || this === userLock)) count(parses, this);
        return codePoint.call(this, index);
      });
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          jsonProbe.mockRestore();
          tomlProbe.mockRestore();
        }),
      );
      const receipt = () => ({
        reads: files.map((file) => reads.get(file) ?? 0),
        parses: texts.map((source) => parses.get(source) ?? 0),
      });
      const config = ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: user } }));
      yield* workspaceQuery(
        Effect.gen(function* () {
          const initialized = receipt();
          expect(initialized).toEqual({ reads: [1, 0, 1, 0, 0], parses: [1, 0, 1, 0, 0] });
          const normal = yield* lintProjectWithHome(project, user);
          const first = receipt();
          expect(normal.outcome).toBe("success");
          expect(normal.document.summary.exitCategory).toBe("warnings");
          const strict = yield* lintProjectWithHome(project, user, { strict: true });
          expect(strict.outcome).toBe("fail");
          expect(strict.document.findings).toEqual(normal.document.findings);
          const model = yield* workspaceScopeModel({
            scope: "project",
            projectRoot: project.root,
            userHome: user,
          });
          expect(Option.getOrUndefined(yield* model.state.settingsJson)).toMatchObject({
            lint: { rules: expect.any(Object) },
          });
          expect(first).toEqual({ reads: [2, 1, 2, 1, 0], parses: [1, 1, 1, 1, 0] });
          expect(receipt()).toEqual(first);
          // Different explicit roots never inherit the executing user's decoded settings.
          const alternate = yield* workspaceScopeState({ scope: "user", userHome: another });
          expect(Option.getOrUndefined(yield* alternate.settings)?.owner).toBe("@other-identity");
          const selected = yield* workspaceScopeState({ scope: "user", userHome: user });
          expect(Option.getOrUndefined(yield* selected.settings)?.owner).toBe("@user-identity");
          project.writeSettings({
            lint: { rules: isolatedLintRules("workspace/skills-artifacts-correct", "off") },
          });
          const changed = project.readFile("axm.json");
          texts.push(changed);
          const fresh = yield* verifyWorkspaceRead(
            lintProjectWithHome(project, user, { strict: true }),
          );
          expect(fresh.document.summary.exitCategory).toBe("clean");
          expect(fresh.outcome).toBe("success");
          expect(receipt()).toEqual({ reads: [3, 2, 3, 2, 1], parses: [1, 1, 1, 1, 1, 1] });
          project.writeSettings({ agents: 7 });
          const incompatible = project.readFile("axm.json");
          texts.push(incompatible);
          yield* verifyWorkspaceRead(
            Effect.gen(function* () {
              const view = yield* workspaceScopeModel({
                scope: "project",
                projectRoot: project.root,
                userHome: user,
              });
              expect((yield* Effect.flip(view.state.settings))._tag).toBe("SettingsDecodeError");
              expect(Option.getOrUndefined(yield* view.state.settingsJson)).toMatchObject({
                agents: 7,
              });
            }),
          );
          expect(parses.get(incompatible)).toBe(1);
        }),
      ).pipe(Effect.provide(lintServices(project, recorder).pipe(Layer.provideMerge(config))));
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
