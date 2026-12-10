import * as fs from "node:fs";
import * as path from "node:path";
import { expect, it } from "@effect/vitest";
import { vi } from "vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { makeFileRegistry } from "@agentxm/registry-client/testing";
import { SetupWorkspace } from "@agentxm/workspace-features/configuration";
import * as inspection from "@agentxm/workspace-features/inspection";
import { HandoffSkills, InstallExtensions } from "@agentxm/workspace-features/lifecycle";
import { WorkspaceLocation } from "@agentxm/workspace-kernel/workspace-state";
import { OperationExitLive } from "../cli-runtime/index.js";
import { runCommand } from "../app.js";
import * as runtime from "../runtime.js";
import { TelemetryClientTest } from "../telemetry/index.js";
import { makeApplicationHomeFixture } from "../test-support/application-home-fixture.js";
import { loadCommandInventory } from "../test-support/command-inventory.js";
import { makeTestScreen } from "../test-support/test-screen.js";

// Observe the feature arguments at the application's package import. Every
// recorder calls the real function, including when its command returns a refusal.
vi.mock("@agentxm/workspace-features/inspection", async (original) => {
  const api = await original<typeof inspection>();
  return {
    ...api,
    checkLocal: vi.fn(api.checkLocal),
    listSkills: vi.fn(api.listSkills),
    listSubagents: vi.fn(api.listSubagents),
    listMcpServers: vi.fn(api.listMcpServers),
    listHooks: vi.fn(api.listHooks),
    listPacks: vi.fn(api.listPacks),
    listRules: vi.fn(api.listRules),
  };
});

const rows = Object.entries(loadCommandInventory().routes).flatMap(([route, definition]) => {
  const flags = definition.flags.map((flag) => flag.name);
  return flags.includes("scope") ? [{ route, flags }] : [];
});

const lists = {
  skills: "listSkills",
  subagents: "listSubagents",
  mcps: "listMcpServers",
  hooks: "listHooks",
  packs: "listPacks",
  rules: "listRules",
} as const;

const selectors = (route: string, all: boolean) => {
  const words = route.split(" ");
  const group = words[0] ?? "";
  const verb = words.at(-1);
  const subject = "@acme/" + (words.length === 1 ? "skills" : group) + "/example";
  if (verb === "show" || verb === "check") return all ? ["--all"] : ["example"];
  if (verb === "install") return [subject, ...(all ? ["--all"] : [])];
  if (route === "skills handoff") return all ? ["--all"] : ["--skill", "example"];
  if (route === "lint") return ["--fix"];
  if (route === "hooks configure") return ["example", "--configuration", "{}"];
  if (route === "hooks test") return ["hooks/example"];
  if (route === "instructions adopt") return ["knowledge"];
  if (route === "lock export") return ["--format", "cyclonedx"];
  if (route === "mcps add") return ["context", "--url", "https://mcp.example.test/context"];
  if (route === "agents add") return ["cursor"];
  if (route === "agents remove") return ["claude-code"];
  if (group === "instructions") return [];
  if (group === "knowledge" && (verb === "get" || verb === "related" || verb === "resolve"))
    return ["@acme/knowledge/example#topic"];
  if (
    verb === "migrate" ||
    (words.length === 1 && ["uninstall", "enable", "disable"].includes(group))
  )
    return [subject];
  if (verb === "uninstall" || verb === "enable" || verb === "disable" || verb === "unpack")
    return ["example"];
  return [];
};

it.live.each(rows)("binds selected workspace and subjects through $route", ({ route, flags }) =>
  Effect.scoped(
    Effect.gen(function* () {
      const home = yield* Effect.acquireRelease(
        Effect.sync(makeApplicationHomeFixture),
        (fixture) => Effect.sync(fixture.cleanup),
      );
      const registry = makeFileRegistry({ root: path.join(home.root, "registry") });
      const versions = [{ version: "1.0.0", body: "Public package fixture" }];
      registry.writeSkill("example", versions);
      registry.writeSubagent("example", versions);
      registry.writeRule("example", versions);
      registry.writeHook("example", versions);
      registry.writeMcp("example", versions);
      registry.writeKnowledge("example", versions);
      registry.writePack("example", [{ version: "1.0.0", dependencies: {} }]);
      const roots = {
        project: home.invoking,
        user: path.join(home.applicationHome, ".axm", "workspace"),
      };
      const agents = { project: "claude-code", user: "cursor" };
      for (const scope of ["project", "user"] as const) {
        fs.mkdirSync(roots[scope], { recursive: true });
        fs.writeFileSync(
          path.join(roots[scope], "axm.json"),
          JSON.stringify({
            owner: "@" + scope,
            agents: [agents[scope]],
            instructionFiles: false,
            defaultRegistry: registry.source.name,
            sources: [registry.source],
          }),
        );
      }
      const screen = makeTestScreen();
      const stdout = vi.spyOn(process.stdout, "write");
      const config = ConfigProvider.fromEnv({ env: { AXM_USER_HOME: home.applicationHome } });
      const observed: Array<{ scope: string; settingsPath: string }> = [];
      const bind = runtime.withWorkspace;
      vi.spyOn(runtime, "withWorkspace").mockImplementation(
        (options) => (program) =>
          bind(options)(
            Effect.flatMap(WorkspaceLocation, (location) =>
              Effect.sync(() => {
                observed.push({ scope: location.scope, settingsPath: location.settingsPath });
              }),
            ).pipe(Effect.andThen(program)),
          ),
      );
      const prepare = SetupWorkspace.prepare;
      const setup = vi.spyOn(SetupWorkspace, "prepare").mockImplementation((...args) =>
        prepare(...args).pipe(
          Effect.tap((candidate) =>
            Effect.sync(() => {
              if (candidate._tag === "SetupWorkspace")
                observed.push({
                  scope: candidate.request.scope,
                  settingsPath: candidate.settingsPath,
                });
            }),
          ),
        ),
      );
      const check = vi.mocked(inspection.checkLocal);
      const show = vi.spyOn(inspection.LocalInspection, "query");
      const knowledgeList = vi.spyOn(inspection.ListKnowledge, "query");
      const handoff = vi.spyOn(HandoffSkills, "prepare");
      const apply = vi.spyOn(InstallExtensions, "previewOrApply");
      const installed = vi.spyOn(InstallExtensions, "prepare");
      const [group, operation] = route.split(" ");
      const verb = operation ?? group;
      const list = Object.entries(lists).find(([name]) => name === group)?.[1];
      const typedList = list === undefined ? undefined : vi.mocked(inspection[list]);
      const run = (argv: ReadonlyArray<string>) =>
        runCommand(argv, true).pipe(
          Effect.result,
          Effect.provide(Layer.mergeAll(screen.layer, TelemetryClientTest, OperationExitLive)),
          Effect.provideService(ConfigProvider.ConfigProvider, config),
        );
      for (const scope of ["project", "user"] as const) {
        observed.length = 0;
        vi.clearAllMocks();
        const all = flags.includes("all") && scope === "user";
        const agent = flags.includes("agent") ? agents[scope] : undefined;
        const argv = [
          "-C",
          home.invoking,
          "--json",
          "--quiet",
          "--non-interactive",
          ...route.split(" "),
          ...selectors(route, all),
          "--scope",
          scope,
          ...(agent === undefined ? [] : ["--agent", agent]),
          ...(flags.includes("preview") ? ["--preview"] : []),
        ];
        yield* run(argv);
        const location = { scope, settingsPath: path.join(roots[scope], "axm.json") };
        expect(observed, argv.join(" ")).toContainEqual(location);
        expect(
          observed.every(
            (found) =>
              found.scope === location.scope && found.settingsPath === location.settingsPath,
          ),
        ).toBe(true);
        if (agent === undefined) continue;
        if (verb === "show" || verb === "check") {
          const input = verb === "check" ? check.mock.calls[0]?.[0] : show.mock.calls[0]?.[0];
          expect(input?.agents).toEqual([agent]);
          expect(input?.selection).toEqual(
            all ? { kind: "all" } : { kind: "identities", identities: ["example"] },
          );
        } else if (verb === "list") {
          expect(
            (group === "knowledge"
              ? knowledgeList.mock.calls[0]?.[0]
              : typedList?.mock.calls[0]?.[0]
            )?.agents,
          ).toEqual([agent]);
        } else if (verb === "install") {
          expect(installed.mock.calls[0]?.[0]).toMatchObject({ all, workspaceAgents: [agent] });
          apply.mockClear();
          const otherAgent = agents[scope === "user" ? "project" : "user"];
          stdout.mockClear();
          const refused = yield* run(argv.map((word) => (word === agent ? otherAgent : word)));
          expect(refused).toMatchObject({ _tag: "Success", success: { exitCode: 2 } });
          const error = Schema.decodeUnknownSync(
            Schema.fromJsonString(
              Schema.Struct({
                ok: Schema.Boolean,
                code: Schema.String,
                detail: Schema.String,
              }),
            ),
          )(stdout.mock.calls.map(([chunk]) => String(chunk)).join(""));
          expect(error).toMatchObject({
            ok: false,
            code: "usage",
            detail: expect.stringContaining("different configured agent set"),
          });
          expect(apply).not.toHaveBeenCalled();
        } else if (route === "skills handoff") {
          expect(handoff.mock.calls[0]?.[0]).toMatchObject({ all, workspaceAgents: [agent] });
        } else if (route === "setup") {
          expect(setup.mock.calls[0]?.[0]).toMatchObject({ scope, agents: [agent] });
        } else throw new Error("Missing agent-selection witness for " + route);
        expect(fs.existsSync(path.join(roots[scope], "axm.lock"))).toBe(false);
      }
    }).pipe(
      Effect.provide(runtime.baseLayer),
      Effect.ensuring(Effect.sync(() => vi.restoreAllMocks())),
    ),
  ),
);
