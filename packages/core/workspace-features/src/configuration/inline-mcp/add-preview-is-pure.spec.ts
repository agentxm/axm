import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { defineSpecification } from "@agentxm/specification-metadata";

import { AddInlineMcpServer } from "./add-inline-mcp-server.js";
import { makeConfigurationFixture, type ConfigurationFixture } from "../testing.js";
import { runInlineMcpAdd } from "./test-helpers.js";

export const specification = defineSpecification({
  requirement: "cli/mcps/add/preview-is-pure",
  title: "Inline MCP connection add preview describes the entry without changing any state",
  statement:
    "When mcps add runs in preview mode for an inline MCP connection the workspace does not yet configure, it shall describe configuring a connection and report the settings entry and native realization it would apply with a previewed outcome and shall not change settings, native MCP configuration, or any other workspace state.",
  class: "functional",
  role: "experience",
  goals: ["safe-repetition", "workspace-intent-fidelity"],
  boundaryRationale:
    "Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: ["cli/mcps/add/records-and-realizes-inline-configuration"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Inline MCP connection add preview purity", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  const fixture = (): ConfigurationFixture => {
    const created = makeConfigurationFixture({ settings: { agents: ["claude-code"] } });
    cleanups.push(created.cleanup);
    return created;
  };

  it.effect("refuses request metadata without echoing its value or modifying the workspace", () => {
    const workspace = fixture();
    const before = workspace.snapshot();
    return workspace
      .provide(
        Effect.gen(function* () {
          const failure = yield* AddInlineMcpServer.prepare({
            name: "demo",
            url: "https://example.test/mcp",
            env: [],
            headers: ["McP-PaRaM-Region=sentinel-private"],
          }).pipe(Effect.flip);
          expect(failure).toMatchObject({ detail: expect.stringContaining("McP-PaRaM-Region") });
          expect(JSON.stringify(failure)).not.toContain("sentinel-private");
          expect(workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "names clients and symbolic references without mistaking literal headers for inputs",
    () => {
      const workspace = fixture();
      const before = workspace.snapshot();
      return workspace
        .provide(
          Effect.gen(function* () {
            const outcome = yield* runInlineMcpAdd(
              {
                name: "demo",
                url: "https://example.test/mcp?tenant=hidden",
                env: [],
                headers: ["env=sentinel-private"],
                headerEnv: ["Authorization=SERVICE_AUTHORIZATION"],
              },
              "preview",
            );
            expect(outcome).toMatchObject({
              outcome: "previewed",
              operationResult: {
                description: { value: expect.stringContaining("Clients: claude-code") },
              },
            });
            if ("operationResult" in outcome) {
              const review = JSON.stringify(outcome.operationResult.description);
              expect(review).toContain("Authorization from SERVICE_AUTHORIZATION");
              expect(review).toContain("Inputs: SERVICE_AUTHORIZATION");
              expect(review).not.toContain("sentinel-private");
              expect(review).not.toContain("tenant=hidden");
            }
            expect(workspace.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("a previewed add of a new inline server changes no protected state", () => {
    const workspace = fixture();
    const before = workspace.snapshot();
    return workspace
      .provide(
        Effect.gen(function* () {
          const outcome = yield* runInlineMcpAdd(
            { name: "demo", command: "node server.js", env: [], headers: [] },
            "preview",
          );

          expect(outcome).toMatchObject({
            outcome: "previewed",
            operationResult: {
              name: "Add MCP connection",
              units: [
                expect.objectContaining({
                  label: "mcps/demo",
                  state: "ready",
                  proposal: "created",
                }),
              ],
            },
          });
          expect(workspace.snapshot()).toEqual(before);
          expect(workspace.exists(".mcp.json")).toBe(false);
          expect(workspace.readFile("axm.json")).not.toContain("demo");
          expect(workspace.interactionState().confirmApplyChangesCalls).toEqual([]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "a previewed add without a transport reports the usage failure and changes nothing",
    () => {
      const workspace = fixture();
      const before = workspace.snapshot();
      return workspace
        .provide(
          Effect.gen(function* () {
            const failure = yield* AddInlineMcpServer.prepare({
              name: "demo",
              env: [],
              headers: [],
            }).pipe(Effect.flip);

            expect(failure).toMatchObject({
              _tag: "OperationRefused",
              diagnostic: { kind: "workspace-configuration-failed" },
              category: "usage",
              detail: expect.stringContaining("only configures inline MCP connections"),
            });
            expect(workspace.snapshot()).toEqual(before);
            expect(workspace.interactionState().confirmApplyChangesCalls).toEqual([]);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );
});
