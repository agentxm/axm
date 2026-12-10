/**
 * Agent-directory scanner: covers per-agent skill and subagent
 * directories declared by the existing `AgentRegistry`. Each occurrence
 * carries an `agent-dir` discriminator parameterized by `agentId` and the
 * subject `type`.
 */

import { expect, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import { AGENT_DESCRIPTORS } from "@agentxm/extension-model/unstable/agents/registry";
import { buildFixture } from "../__fixtures__/builder.js";
import { makeDiagnostics, type Warning } from "../diagnostics.js";
import { makeAgentDirScanner } from "../scanners/agent-dir.js";

const WORKSPACE_ROOT = "/ws";
const USER_HOME = "/home/user";

layer(Path.layer, { excludeTestServices: true })("agent-dir scanner", (it) => {
  it.effect("emits Codex TOML subagent occurrences", () =>
    Effect.gen(function* () {
      const codexDescriptor = AGENT_DESCRIPTORS.codex;
      const deps = yield* buildFixture({
        workspaceRoot: WORKSPACE_ROOT,
        userHome: USER_HOME,
        project: {
          agentDirs: {
            codex: {
              "agents/code-reviewer.toml": 'name = "code-reviewer"\n',
            },
          },
        },
      });
      const ref = yield* Ref.make<ReadonlyArray<Warning>>([]);
      const occurrences = yield* makeAgentDirScanner({
        type: "subagent",
        nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
        fs: deps.fs,
        path: deps.path,
        workspaceRoot: WORKSPACE_ROOT,
        scope: "project",
        diagnostics: makeDiagnostics(ref),
        agentRegistry: {
          ...AGENT_DESCRIPTORS,
          codex: {
            ...codexDescriptor,
            subagents: {
              locations: [
                {
                  scope: "project",
                  root: "project",
                  path: ".agents/agents",
                  shape: "directory",
                  role: "primary",
                  status: "canonical",
                  applicability: { kind: "always" },
                  provenance: { kind: "capability-sources" },
                },
              ],
              scopes: ["user", "project"],
              writerSupported: true,
            },
          },
        },
      });
      const subagents = occurrences.filter(
        (occurrence) => occurrence.type === "subagent" && occurrence.agentId === "codex",
      );
      expect(subagents).toHaveLength(1);
      expect(subagents[0]?.name).toBe("code-reviewer");
      expect(subagents[0]?.contentLocation).toBe("/ws/.agents/agents/code-reviewer.toml");
    }),
  );
});
