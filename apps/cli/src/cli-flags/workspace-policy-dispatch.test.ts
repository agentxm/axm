import * as fs from "node:fs";
import * as path from "node:path";
import { expect, it } from "@effect/vitest";
import { vi } from "vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { makeFileRegistry } from "@agentxm/registry-client/testing";
import {
  ManagedOutputOverrides,
  type ManagedOutputOverrideFlags,
} from "@agentxm/workspace-kernel/projection";
import { ReleaseAgePosture } from "@agentxm/workspace-kernel/resolution";
import { TraceInvocation } from "../cli-runtime/trace-invocation.js";
import { OperationExitLive } from "../cli-runtime/index.js";
import { rootCommand, runCommand } from "../app.js";
import { commandSpec } from "../cli-parameters.js";
import { registeredCommandCapabilities } from "../root/shared/command-capabilities.js";
import * as runtime from "../runtime.js";
import { TelemetryClientTest } from "../telemetry/index.js";
import { makeApplicationHomeFixture } from "../test-support/application-home-fixture.js";
import { makeTestScreen } from "../test-support/test-screen.js";

const policies = ["ignore-release-age", "replace-unrecorded", "discard-modified"];
const routes = registeredCommandCapabilities(rootCommand).flatMap(({ path, command }) => {
  const flags = commandSpec(command)
    .flags.map((flag) => flag.name)
    .filter((flag) => policies.includes(flag));
  return flags.length === 0 ? [] : [{ route: path.join(" "), flags }];
});

const operands = (route: string) => {
  const [group, subcommand] = route.split(" ");
  const verb = subcommand ?? group;
  if (route === "agents add") return ["cursor"];
  if (route === "agents remove") return ["claude-code"];
  if (group === "instructions" || verb === "sync" || verb === "init" || verb === "update")
    return [];
  const type = subcommand === undefined ? "skills" : group;
  const subject = "@acme/" + type + "/example";
  if (verb === "demote") return [subject, subject];
  if (verb === "install" || verb === "migrate" || subcommand === undefined) return [subject];
  return ["example"];
};

it.live.each(routes)("dispatches each independent policy through $route", ({ route, flags }) =>
  Effect.scoped(
    Effect.gen(function* () {
      const home = yield* Effect.acquireRelease(
        Effect.sync(makeApplicationHomeFixture),
        (fixture) => Effect.sync(fixture.cleanup),
      );
      const registry = makeFileRegistry({ root: path.join(home.root, "registry") });
      const version = [{ version: "1.0.0", body: "Public extension fixture." }];
      registry.writeSkill("example", version);
      registry.writeSubagent("example", version);
      registry.writeRule("example", version);
      registry.writeHook("example", version);
      registry.writeMcp("example", version);
      registry.writePack("example", [{ version: "1.0.0", dependencies: {} }]);
      registry.writeKnowledge("example", version);
      const settings = JSON.stringify({
        owner: "@acme",
        agents: ["claude-code"],
        defaultRegistry: registry.source.name,
        sources: [registry.source],
        instructionFiles: false,
        skills: { example: { source: "@acme/skills/example" } },
      });
      const settingsFile = path.join(home.invoking, "axm.json");
      fs.writeFileSync(settingsFile, settings);
      const screen = makeTestScreen();
      const release: string[] = [];
      const projection: ManagedOutputOverrideFlags[] = [];
      const provideRelease = runtime.withReleaseAgePosture;
      const provideProjection = runtime.withManagedOutputOverrides;
      yield* Effect.acquireRelease(
        Effect.sync(() =>
          vi.spyOn(runtime, "withReleaseAgePosture").mockImplementation(
            (ignore) => (program) =>
              provideRelease(ignore)(
                Effect.flatMap(ReleaseAgePosture, (selected) =>
                  Effect.sync(() => {
                    release.push(selected);
                  }),
                ).pipe(Effect.andThen(program)),
              ),
          ),
        ),
        (spy) => Effect.sync(() => spy.mockRestore()),
      );
      yield* Effect.acquireRelease(
        Effect.sync(() =>
          vi.spyOn(runtime, "withManagedOutputOverrides").mockImplementation(
            (value) => (program) =>
              provideProjection(value)(
                Effect.flatMap(ManagedOutputOverrides, (selected) =>
                  Effect.sync(() => {
                    projection.push(selected);
                  }),
                ).pipe(Effect.andThen(program)),
              ),
          ),
        ),
        (spy) => Effect.sync(() => spy.mockRestore()),
      );
      const output = yield* Effect.acquireRelease(
        Effect.sync(() => vi.spyOn(process.stdout, "write")),
        (spy) => Effect.sync(() => spy.mockRestore()),
      );
      for (const flag of [undefined, ...flags]) {
        release.length = projection.length = 0;
        output.mockClear();
        const argv = [
          "-C",
          home.invoking,
          "--json",
          "--quiet",
          "--non-interactive",
          ...route.split(" "),
          ...operands(route),
          "--preview",
          ...(flag === undefined ? [] : ["--" + flag]),
        ];
        // A domain refusal is evidence only for dispatch. Owned behavioral specifications
        // exercise the real holdback, replacement and deletion decisions separately.
        const modes = new Set<string>();
        const result = yield* runCommand(argv).pipe(
          Effect.result,
          Effect.provideService(TraceInvocation, (facts) => {
            const mode = facts["axm.operation.mode"];
            if (mode !== undefined && mode !== "unresolved") modes.add(mode);
          }),
          Effect.provide(Layer.mergeAll(screen.layer, TelemetryClientTest, OperationExitLive)),
          Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromEnv({ env: { AXM_USER_HOME: home.applicationHome } }),
          ),
        );
        expect([...modes], argv.join(" ")).toEqual(["preview"]);
        if (result._tag === "Success") {
          const wire = Schema.decodeUnknownSync(
            Schema.fromJsonString(Schema.Struct({ ok: Schema.Boolean })),
          )(output.mock.calls.map(([chunk]) => String(chunk)).join(""));
          expect(wire.ok).toBe(result.success.exitCode === 0);
        }
        if (flags.includes("ignore-release-age"))
          expect(release, argv.join(" ")).toEqual([
            flag === "ignore-release-age" ? "ignore" : "enforce",
          ]);
        if (flags.includes("replace-unrecorded") || flags.includes("discard-modified")) {
          expect(projection, argv.join(" ")).toHaveLength(1);
          expect(projection[0]?.replaceUnrecorded === true).toBe(flag === "replace-unrecorded");
          expect(projection[0]?.discardModified === true).toBe(flag === "discard-modified");
        }
        expect(fs.readFileSync(settingsFile, "utf8")).toBe(settings);
        expect(fs.existsSync(path.join(home.invoking, "axm.lock"))).toBe(false);
      }
    }).pipe(Effect.provide(runtime.baseLayer)),
  ),
);
