import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { defineSpecification } from "@agentxm/specification-metadata";

import { makeSpecWorkspace } from "../../../test-support/install-harness.js";
import { makeFileRegistry } from "@agentxm/registry-client/testing";
import { acceptExecutionChangesFlag } from "../../../cli-flags/index.js";
import { handleInstall } from "../../install/handler.js";
import { handleList } from "../list.js";
import { rendered } from "../../../test-support/test-screen.js";

export const specification = defineSpecification({
  requirement: "cli/mcps/list/human-inventory-separates-local-name-and-source",
  title: "The human MCP inventory shows local name and source as separate columns",
  statement:
    "When listing MCP connections, AXM shall count each local name once and present local names, sources and available package versions as separate columns so connections sharing one source remain individually identifiable.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "actionable-diagnostics"],
  boundaryRationale:
    "The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: ["cli/mcps/list/local-name-source-and-resolution-are-distinct"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("List locally named MCP connections for a person", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  const setup = () =>
    Effect.gen(function* () {
      const registry = makeFileRegistry();
      registry.writeMcp("context", [{ version: "1.0.0" }]);
      const workspace = makeSpecWorkspace({ settings: { sources: [registry.source] } });
      cleanups.push(workspace.cleanup, registry.cleanup);
      for (const localName of ["work-context", "personal-context"]) {
        yield* handleInstall({
          type: Option.some("mcp-server"),
          source: Option.some("@acme/mcps/context"),
          selectors: { "mcp-server": [] },
          all: false,
          preview: false,
          bind: [],
          bindEnv: [],
          localName: Option.some(localName),
          bundled: false,
        }).pipe(
          Effect.provideService(acceptExecutionChangesFlag, true),
          Effect.provide(workspace.layer),
        );
      }
      workspace.rendererState.docs.length = 0;
      return workspace;
    });

  it.effect("shows local name, source, and version as separate table columns", () =>
    Effect.gen(function* () {
      const workspace = yield* setup();

      yield* handleList().pipe(Effect.provide(workspace.layer));

      const text = rendered(workspace.rendererState);
      expect(text).toContain("2 MCP connections");
      expect(text).toMatch(/Local name.*Source.*Version/u);
      expect(text).toContain("Agent configuration not checked");
      expect(text).toContain(".mcp.json");
      expect(text).toContain("Claude Code");
      for (const local of ["work-context", "personal-context"]) {
        const line = text.split("\n").find((line) => line.includes(local));
        expect(line).toContain("test:@acme/mcps/context");
        expect(line).toContain("1.0.0");
      }
    }),
  );
});
