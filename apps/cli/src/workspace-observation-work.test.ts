import * as fs from "node:fs";
import * as path from "node:path";
import { makeFileRegistry } from "@agentxm/registry-client/testing";
import { vi } from "vitest";
import { expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";

import { runCommand } from "./app.js";
import { baseLayer } from "./runtime.js";
import { TelemetryClientTest } from "./telemetry/index.js";
import { makeApplicationHomeFixture } from "./test-support/application-home-fixture.js";
import { makeTestScreen } from "./test-support/test-screen.js";

it.live(
  "bounds instruction discovery through the parser, workspace selection and production commands",
  () =>
    Effect.scoped(
      Effect.gen(function* () {
        const home = yield* Effect.acquireRelease(
          Effect.sync(makeApplicationHomeFixture),
          (fixture) => Effect.sync(fixture.cleanup),
        );
        const registry = makeFileRegistry({ root: path.join(home.root, "registry") });
        const version = [{ version: "1.0.0", body: "Review changes." }];
        registry.writeRule("review", version);
        registry.writeKnowledge("guide", version);
        fs.writeFileSync(
          path.join(home.invoking, "axm.json"),
          JSON.stringify({
            owner: "@acme",
            agents: ["claude-code"],
            instructionFiles: { fileName: "AGENTS.md" },
            defaultRegistry: registry.source.name,
            sources: [registry.source],
          }),
        );
        const sentinel = path.join(home.invoking, "ordinary", "nested");
        fs.mkdirSync(sentinel, { recursive: true });
        fs.writeFileSync(path.join(sentinel, "README.md"), "Ordinary documentation.\n");
        const screen = makeTestScreen();
        // These spies call through to the native implementations. Recording at this
        // port includes the filesystem supplied by independently composed runtime layers.
        const phases: Array<"unlocked" | "locked"> = [];
        // This ordinary leaf has no managed files and no owner other than the
        // recursive instruction scanner. The real holder identifies its authority.
        const holder = path.join(
          home.invoking,
          ".axm",
          "tmp",
          "workspace-transition.lock",
          "holder.json",
        );
        const readdir = fs.promises.readdir;
        yield* Effect.acquireRelease(
          Effect.sync(() =>
            vi.spyOn(fs.promises, "readdir").mockImplementation((directory, options) => {
              if (directory === sentinel)
                phases.push(fs.existsSync(holder) ? "locked" : "unlocked");
              return readdir(directory, options);
            }),
          ),
          (spy) => Effect.sync(() => spy.mockRestore()),
        );
        const stdout = yield* Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(process.stdout, "write")),
          (spy) => Effect.sync(() => spy.mockRestore()),
        );
        const invoke = (argv: ReadonlyArray<string>) =>
          runCommand(
            [
              "-C",
              home.invoking,
              "--json",
              "--non-interactive",
              ...(argv.includes("--verbose") ? [] : ["--quiet"]),
              ...argv,
            ],
            true,
          ).pipe(
            Effect.provide(Layer.merge(screen.layer, TelemetryClientTest)),
            Effect.provideService(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromEnv({ env: { AXM_USER_HOME: home.applicationHome } }),
            ),
          );
        for (const reference of ["@acme/rules/review", "@acme/knowledge/guide"]) {
          const result = yield* invoke(["install", reference]);
          expect(result.exitCode, reference).toBe(0);
        }
        const settings = fs.readFileSync(path.join(home.invoking, "axm.json"), "utf8");
        const lock = fs.readFileSync(path.join(home.invoking, "axm.lock"), "utf8");
        for (const { argv, expected, outcome } of [
          { argv: ["list"], expected: [], outcome: "completed" },
          { argv: ["agents", "capabilities", "claude-code"], expected: [], outcome: "completed" },
          { argv: ["cache", "status"], expected: [], outcome: "completed" },
          { argv: ["sync", "--preview"], expected: ["unlocked", "unlocked"], outcome: "no-op" },
          { argv: ["update"], expected: ["unlocked", "locked"], outcome: "no-op" },
          { argv: ["update", "--verbose"], expected: ["unlocked", "locked"], outcome: "no-op" },
        ]) {
          phases.length = 0;
          stdout.mockClear();
          const result = yield* invoke(argv);
          expect(result.exitCode, argv.join(" ")).toBe(0);
          const document = Schema.decodeUnknownSync(
            Schema.fromJsonString(Schema.Struct({ ok: Schema.Boolean, outcome: Schema.String })),
          )(stdout.mock.calls.map(([chunk]) => String(chunk)).join(""));
          expect(document).toEqual({ ok: true, outcome });
          expect(phases, argv.join(" ")).toEqual(expected);
          expect(fs.readFileSync(path.join(home.invoking, "axm.json"), "utf8")).toBe(settings);
          expect(fs.readFileSync(path.join(home.invoking, "axm.lock"), "utf8")).toBe(lock);
        }
        // A newly authored nested instruction changes the next independent query.
        // Keep it outside the measured ordinary leaf so ownership of its listings stays unique.
        const newRoot = path.join(home.invoking, "new-area");
        fs.mkdirSync(newRoot);
        const statusRoots = Effect.gen(function* () {
          phases.length = 0;
          stdout.mockClear();
          expect((yield* invoke(["instructions", "status"])).exitCode).toBe(0);
          const document = Schema.decodeUnknownSync(
            Schema.fromJsonString(
              Schema.Struct({
                ok: Schema.Literal(true),
                result: Schema.Struct({ roots: Schema.Array(Schema.String) }),
              }),
            ),
          )(stdout.mock.calls.map(([chunk]) => String(chunk)).join(""));
          expect(phases).toEqual(["unlocked"]);
          return document.result.roots;
        });
        expect(yield* statusRoots).not.toContain(newRoot);
        fs.writeFileSync(path.join(newRoot, "AGENTS.md"), "# New instructions\n");
        expect(yield* statusRoots).toContain(newRoot);
      }).pipe(Effect.provide(baseLayer)),
    ),
);
