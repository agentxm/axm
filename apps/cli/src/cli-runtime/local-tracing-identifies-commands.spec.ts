import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Tracer from "effect/Tracer";
import * as fs from "node:fs";
import * as path from "node:path";
import * as ConfigProvider from "effect/ConfigProvider";
import { vi } from "vitest";
import { makeApplicationHomeFixture } from "../test-support/application-home-fixture.js";
import { startupControls } from "../cli-flags/startup-controls.js";
import { machineScreenLayer, makeRecordingStreams } from "../test-support/screen-harness.js";
import { rootCommand, runCommand } from "../app.js";
import { indexCommandRoutes } from "../command-routes.js";
import { processLayer } from "../runtime.js";
import {
  TelemetryClient,
  TelemetryClientTest,
  type TelemetryProperties,
} from "../telemetry/index.js";
import { COMMAND_ROUTE_ALLOCATION } from "../test-support/command-routes.js";
import { makeTestScreen } from "../test-support/test-screen.js";
import { TraceInvocation, type InvocationTraceAttributes } from "./trace-invocation.js";
import { withLocalTracing } from "./index.js";
import { localTracingCollector } from "../test-support/local-tracing-collector.js";

export const specification = defineSpecification({
  requirement: "cli/local-tracing-identifies-commands",
  title: "Local traces identify the dispatched command without its private operands",
  statement:
    "An explicitly traced invocation shall identify the parser-validated command route, execution mode selected from parsed inputs, and semantic outcome using the registered command vocabulary, including built-in and failing dispatch paths, without recording private operands.",
  class: "functional",
  role: "interface",
  goals: ["actionable-diagnostics"],
  boundary: "platform",
  boundaryRationale:
    "The production parser and dispatcher traverse the real command tree with production runtime services and a recording Output; the tracer records emitted command facts without asserting OTLP delivery.",
  methods: ["decision-table", "example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const identity = indexCommandRoutes(rootCommand);

describe("Command trace identity", () => {
  it("admits exactly the independent registered-route inventory and the unresolved fallback", () => {
    expect([...identity.routes].sort()).toEqual(
      [
        ...COMMAND_ROUTE_ALLOCATION.map(({ path }) => path.join(" ") || "root"),
        "unresolved",
      ].sort(),
    );
    expect(identity.resolve(["private-unregistered-route"]).trace["axm.command.route"]).toBe(
      "unresolved",
    );
  });

  it.effect("agrees on machine help, dispatch and tracing across the registered command tree", () =>
    Effect.forEach(
      COMMAND_ROUTE_ALLOCATION,
      ({ path }) =>
        Effect.gen(function* () {
          const attributes: InvocationTraceAttributes[] = [];
          const spans: Tracer.NativeSpan[] = [];
          const argv = [...path, "-jh"];
          expect(startupControls(argv).format, path.join(" ")).toBe("json");
          const streams = makeRecordingStreams();
          let started = false;
          yield* runCommand(
            argv,
            Effect.sync(() => {
              started = true;
            }),
          ).pipe(
            Effect.provide(
              Layer.mergeAll(processLayer, machineScreenLayer(streams), TelemetryClientTest),
            ),
            Effect.provideService(TraceInvocation, (value) => attributes.push(value)),
            Effect.withTracer(
              Tracer.make({
                span(options) {
                  const span = new Tracer.NativeSpan(options);
                  spans.push(span);
                  return span;
                },
              }),
            ),
          );
          expect(started, path.join(" ")).toBe(false);
          expect(JSON.parse(streams.lines("stdout").join("\n"))).toMatchObject({
            type: "help",
            usage: expect.stringContaining(["axm", ...path].join(" ")),
          });
          const command = spans.find((span) => span.name === "axm.cli.command");
          expect(command?.attributes.get("axm.command.route"), path.join(" ")).toBe(
            path.join(" ") || "root",
          );
          expect(command?.attributes.get("axm.operation.mode")).toBe("query");
          expect(command?.attributes.get("axm.outcome")).toBe("success");
          expect(attributes).toContainEqual(
            expect.objectContaining({ "axm.command.route": path.join(" ") || "root" }),
          );
        }),
      { concurrency: 4 },
    ),
  );

  it.effect("group and topic help skip startup work even without a help flag", () =>
    Effect.forEach([[], ["skills"], ["help"]], (argv) =>
      Effect.gen(function* () {
        const screen = makeTestScreen();
        let started = false;
        yield* runCommand(
          argv,
          Effect.sync(() => {
            started = true;
          }),
        ).pipe(
          Effect.exit,
          Effect.provide(Layer.mergeAll(processLayer, screen.layer, TelemetryClientTest)),
        );
        expect(started, argv.join(" ")).toBe(false);
      }),
    ),
  );

  it.live(
    "agrees on conditional capabilities across dispatch, the wire result, tracing and telemetry",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const home = yield* Effect.acquireRelease(
            Effect.sync(makeApplicationHomeFixture),
            (fixture) => Effect.sync(fixture.cleanup),
          );
          fs.writeFileSync(
            path.join(home.invoking, "axm.json"),
            JSON.stringify({
              owner: "@acme",
              agents: [],
              skills: {},
            }),
          );
          const output = yield* Effect.acquireRelease(
            Effect.sync(() => vi.spyOn(process.stdout, "write")),
            (spy) => Effect.sync(() => spy.mockRestore()),
          );
          const client = yield* TelemetryClient;
          for (const { args, mode } of [
            { args: [], mode: "query" },
            { args: ["--fix=false"], mode: "query" },
            { args: ["--fix"], mode: "apply" },
            { args: ["--fix", "--preview"], mode: "preview" },
            { args: ["--fix", "--no-preview"], mode: "apply" },
          ]) {
            const argv = ["-C", home.invoking, "lint", "-qj", "--non-interactive=false", ...args];
            const modes = new Set<string>();
            const invoked: TelemetryProperties[] = [];
            const screen = makeTestScreen({ machine: true });
            output.mockClear();
            yield* runCommand(argv).pipe(
              Effect.provide(screen.layer),
              Effect.provideService(TelemetryClient, {
                ...client,
                trackEvent: (name, properties) =>
                  Effect.sync(() => {
                    if (name === "command_invoked" && properties !== undefined)
                      invoked.push(properties);
                  }),
              }),
              Effect.provideService(TraceInvocation, (facts) => {
                const selected = facts["axm.operation.mode"];
                if (selected !== undefined && selected !== "unresolved") modes.add(selected);
              }),
              Effect.provideService(
                ConfigProvider.ConfigProvider,
                ConfigProvider.fromEnv({ env: { AXM_USER_HOME: home.applicationHome } }),
              ),
            );
            expect(
              JSON.parse(output.mock.calls.map(([chunk]) => String(chunk)).join("")),
            ).toMatchObject({ mode });
            expect([...modes], args.join(" ")).toEqual([mode]);
            expect(invoked).toMatchObject([
              {
                "cli.command": "lint",
                "cli.global.json": "true",
                "cli.global.quiet": "true",
                "cli.flag.fix": String(mode !== "query"),
                "cli.flag.preview": String(mode === "preview"),
              },
            ]);
          }
        }).pipe(Effect.provide(Layer.mergeAll(processLayer, TelemetryClientTest))),
      ),
  );

  it.effect("keeps operands and unknown command words out of failed-dispatch identity", () =>
    Effect.forEach(
      [
        { argv: ["private-unregistered-route", "--help"], route: "root" },
        { argv: ["view"], route: "view" },
        { argv: ["lint", "--preview"], route: "lint" },
        { argv: ["lint", "--fix", "--fix"], route: "lint" },
        {
          argv: ["install", "private-extension-token", "--private-unknown-flag"],
          route: "install",
        },
      ],
      ({ argv, route }) =>
        Effect.gen(function* () {
          const attributes: InvocationTraceAttributes[] = [];
          const renderer = makeTestScreen();
          let started = false;
          yield* runCommand(
            argv,
            Effect.sync(() => {
              started = true;
            }),
          ).pipe(
            Effect.exit,
            Effect.provide(Layer.mergeAll(processLayer, renderer.layer, TelemetryClientTest)),
            Effect.provideService(TraceInvocation, (value) => attributes.push(value)),
          );
          expect(attributes).toContainEqual(
            expect.objectContaining({ "axm.command.route": route }),
          );
          expect(attributes).toContainEqual(expect.objectContaining({ "axm.outcome": "failure" }));
          expect(started).toBe(false);
          expect(JSON.stringify(attributes)).not.toContain("private");
        }),
    ),
  );

  it.live("exports real direct-route identity on both the command and invocation", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const receiver = yield* localTracingCollector();
        const renderer = makeTestScreen();
        yield* withLocalTracing(
          runCommand(["token", "show", "--private-secret-flag"]).pipe(
            Effect.exit,
            Effect.provide(Layer.mergeAll(processLayer, renderer.layer, TelemetryClientTest)),
          ),
          { AXM_TRACE: "1", AXM_TRACE_ENDPOINT: receiver.endpoint },
          { commandRoutes: identity.routes },
        );
        for (const name of ["axm.cli.command", "axm.cli.invocation"]) {
          const span = receiver.spans().find((value) => value.name === name);
          expect(span?.attributes).toContainEqual({
            key: "axm.command.route",
            value: { stringValue: "token show" },
          });
          expect(span?.attributes).toContainEqual({
            key: "axm.operation.mode",
            value: { stringValue: "query" },
          });
          expect(span?.attributes).toContainEqual({
            key: "axm.outcome",
            value: { stringValue: "failure" },
          });
        }
        expect(JSON.stringify(receiver.spans())).not.toContain("private-secret");
      }),
    ),
  );
});
