import { it, expect } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { defineSpecification } from "@agentxm/specification-metadata";
import { checkLocal } from "@agentxm/workspace-features/inspection";
import { paintText } from "../../screen/paint-text.js";
import { makeSpecWorkspace } from "../../test-support/install-harness.js";
import { localInspectionDoc } from "../show/view.js";
import { localCheckOwners } from "./owners.js";
import { localCheckDoc } from "./view.js";

export const specification = defineSpecification({
  requirement: "cli/check/inline-connection-evidence",
  title: "Local checks and inspection identify inline MCP connections",
  statement:
    "Check shall count local MCP connections separately from extensions. Show shall identify the editing location and agent configuration status of an inline connection without presenting package content, version or lockfile fields.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "actionable-diagnostics"],
  boundary: "platform",
  boundaryRationale:
    "Local checks observe native agent configuration and render inspection evidence from a temporary project.",
  methods: ["example"],
  derivedFrom: ["cli/mcps/list/local-name-source-and-resolution-are-distinct"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

it.effect("keeps a missing inline configuration visible without implying a missing package", () => {
  const workspace = makeSpecWorkspace({
    settings: {
      agents: ["codex"],
      mcps: { demo: { connection: { transport: "stdio", command: "example" } } },
    },
  });
  return workspace
    .provide(
      Effect.gen(function* () {
        const document = yield* checkLocal(
          {
            selection: { kind: "all" },
            checks: ["convergence"],
            strict: false,
            userHome: workspace.userHome,
          },
          localCheckOwners,
        );
        const format = { width: 160, colors: false };
        expect(paintText(localCheckDoc(document), format).join("\n")).toContain(
          "1 inline MCP connection",
        );
        for (const verbose of [false, true]) {
          const output = paintText(localInspectionDoc(document.inspection, verbose), format).join(
            "\n",
          );
          expect(output).toContain("axm.json (mcpServers → demo)");
          expect(output).toMatch(/Codex.*missing/u);
          expect(output).not.toMatch(/Local content|Lockfile entry|Source version locked/u);
        }
      }),
    )
    .pipe(Effect.ensuring(Effect.sync(workspace.cleanup)));
});
