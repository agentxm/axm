import { expect, it } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { CanonicalNativePathLive, NativeEntryRemovalLive } from "../locations/live.js";
import { WorkspaceFileWriteLocksLive } from "../settlement/live.js";
import {
  DesiredStateReader,
  emitLockfileToml,
  LOCKFILE_VERSION,
  workspaceQuery,
} from "../workspace-state/index.js";
import {
  handle,
  makeRegistrySkillLockEntry,
  storedLockfileFixture,
  WorkspaceLayerTest,
} from "../workspace-state/testing.js";
import { CodingAgentRepository } from "./agents/coding-agent-repository.js";
import { makeCodingAgentRepository } from "./testing.js";
import { observeConfiguredSkillLocations } from "./skill-location-observation.js";

it.effect(
  "Skill output ownership uses current declarations and accepted sources for direct and Pack members",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const temp = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const project = path.join(temp, "project");
      const home = path.join(temp, "home");
      const inherited = path.join(home, ".axm/workspace/axm.json");
      const manifest = path.join(project, "packs/suite/pack.json");
      const settings = path.join(project, "axm.json");
      const lock = path.join(project, "axm.lock");
      const output = path.join(project, ".agents/skills");
      const endpoint = (host: string) => decodeRegistryEndpointSync("https://" + host);
      const accepted = (host: string) =>
        makeRegistrySkillLockEntry({
          owner: handle("@acme"),
          name: "member",
          endpoint: endpoint(host),
        });
      const write = (file: string, content: string) =>
        fs
          .makeDirectory(path.dirname(file), { recursive: true })
          .pipe(Effect.andThen(fs.writeFileString(file, content)));
      const setAccepted = (host: string) =>
        write(
          lock,
          emitLockfileToml(
            storedLockfileFixture({
              lockfileVersion: LOCKFILE_VERSION,
              skills: { member: accepted(host) },
            }),
          ),
        );
      const setSettings = (local: string) =>
        write(
          settings,
          JSON.stringify({
            owner: "@acme",
            agents: [],
            packs: { suite: "workspace" },
            skills: {
              local,
              paused: { source: "workspace", enabled: false },
              axm: { source: "workspace", origin: "bundled" },
            },
          }),
        );
      yield* setSettings("workspace");
      yield* setAccepted("one.example");
      yield* write(inherited, JSON.stringify({ agents: [] }));
      yield* write(
        manifest,
        JSON.stringify({
          owner: "@acme",
          type: "pack",
          name: "suite",
          version: "1.0.0",
          dependencies: { "@acme/skills/member": "*" },
        }),
      );
      const sources = {
        local: path.join(project, "skills/local/src"),
        paused: path.join(project, "skills/paused/src"),
        member: path.join(project, "agent_extensions/one.example/@acme/skills/member/src"),
        axm: path.join(project, "agent_extensions/registry.agentxm.ai/@agentxm/skills/axm/src"),
      };
      yield* fs.makeDirectory(output, { recursive: true });
      for (const [name, source] of Object.entries(sources)) {
        yield* write(
          path.join(source, "SKILL.md"),
          "---\nname: " + name + "\ndescription: selected\n---\n",
        );
        yield* fs.symlink(source, path.join(output, name));
      }
      const reads: string[] = [];
      const access: string[] = [];
      const port = FileSystem.make({
        ...fs,
        access: (file, options) =>
          Effect.suspend(() => {
            access.push(file);
            return fs.access(file, options);
          }),
        readFile: (file) =>
          Effect.suspend(() => {
            reads.push(file);
            return fs.readFile(file);
          }),
      });
      const native = Layer.mergeAll(
        WorkspaceFileWriteLocksLive,
        NativeEntryRemovalLive,
        CanonicalNativePathLive,
      ).pipe(
        Layer.provideMerge(
          Layer.merge(NodeServices.layer, Layer.succeed(FileSystem.FileSystem, port)),
        ),
      );
      const services = WorkspaceLayerTest({
        scope: "project",
        projectRoot: decodeAbsolutePathSync(project),
      }).pipe(
        Layer.provideMerge(native),
        Layer.provide(
          ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: home } })),
        ),
        Layer.provideMerge(Layer.succeed(CodingAgentRepository, makeCodingAgentRepository([]))),
      );
      yield* Effect.gen(function* () {
        const desired = yield* DesiredStateReader;
        const evaluation = yield* desired.evaluate();
        expect(
          evaluation.graph.nodes.find((n) => n.type === "skill" && n.name === "member"),
        ).toMatchObject({
          identity: { authority: "registry" },
          origins: [{ type: "pack" }],
        });
        const inspectAs = (installed: boolean) =>
          workspaceQuery(
            observeConfiguredSkillLocations({
              type: "skill",
              scope: "project",
              state: "current",
              agentIds: [],
              rows: Object.keys(sources).map((name) => ({
                name,
                installed,
                targetState: name === "paused" ? "disabled" : "enabled",
              })),
            }),
          );
        const inspect = inspectAs(true);
        const owned = (observations: Effect.Success<typeof inspect>, name: string) =>
          observations
            .get(name)
            ?.nativeLocations?.find((unit) => unit.address.path === path.join(output, name))
            ?.ownership;
        reads.length = 0;
        const before = yield* inspect;
        for (const name of Object.keys(sources)) expect(owned(before, name), name).toBe("owned");
        expect(reads).not.toContain(inherited);
        expect(reads).not.toContain(manifest);
        yield* setSettings("@acme/skills/local");
        yield* setAccepted("two.example");
        const newSource = path.join(
          project,
          "agent_extensions/two.example/@acme/skills/member/src",
        );
        yield* write(
          path.join(newSource, "SKILL.md"),
          "---\nname: member\ndescription: changed provider\n---\n",
        );
        reads.length = 0;
        const changed = yield* inspect;
        expect(owned(changed, "local")).toBe("unowned");
        expect(owned(changed, "member")).toBe("unowned");
        expect(owned(changed, "paused")).toBe("owned");
        expect(owned(changed, "axm")).toBe("owned");
        expect(reads.filter((file) => file === settings)).toHaveLength(1);
        expect(reads.filter((file) => file === lock)).toHaveLength(1);
        expect(reads).not.toContain(inherited);
        expect(reads).not.toContain(manifest);
        yield* fs.remove(path.join(output, "member"));
        yield* fs.symlink(newSource, path.join(output, "member"));
        expect(owned(yield* inspect, "member")).toBe("owned");
        const body = path.join(newSource, "SKILL.md");
        const state = (answers: Effect.Success<typeof inspect>) =>
          answers
            .get("member")
            ?.nativeLocations?.find((unit) => unit.address.path === path.join(output, "member"))
            ?.state;
        yield* fs.remove(newSource, { recursive: true });
        access.length = 0;
        expect(state(yield* inspect)).toBe("blocked");
        expect(access).not.toContain(body);
        yield* write(body, "---\nname: member\ndescription: restored\n---\n");
        access.length = 0;
        expect(state(yield* inspect)).toBe("unchanged");
        expect(access.filter((file) => file === body)).toHaveLength(1);
        // A partial package can still declare a native directory name different from its key.
        yield* write(body, "---\nname: alternate-member\ndescription: renamed\n---\n");
        const alternate = path.join(output, "alternate-member");
        yield* fs.symlink(newSource, alternate);
        expect((yield* inspectAs(false)).get("member")?.nativeLocations).toContainEqual(
          expect.objectContaining({
            address: expect.objectContaining({ path: alternate }),
            ownership: "owned",
          }),
        );

        if (process.platform === "darwin") {
          // The short source spelling expands near this host's 1024-byte path limit.
          yield* fs.remove(newSource, { recursive: true });
          yield* fs.symlink("./".repeat(507) + "absent", newSource);
          reads.length = 0;
          const outcome = yield* workspaceQuery(
            Effect.gen(function* () {
              const selected = yield* FileSystem.FileSystem;
              expect((yield* Effect.flip(selected.readDirectory(newSource))).reason._tag).toBe(
                "NotFound",
              );
              return yield* Effect.result(inspect);
            }),
          );
          expect(outcome).toMatchObject({
            _tag: "Failure",
            failure: { reason: { cause: { code: "ENAMETOOLONG" } } },
          });
          expect(reads).toContain(body);
        }
      }).pipe(Effect.provide(services));
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
