import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { afterEach } from "vitest";

import { defineSpecification } from "@agentxm/specification-metadata";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { McpServerManifestSchema } from "@agentxm/extension-model/unstable/mcps/manifest-schema";

import { CreateExtension } from "../../index.js";
import {
  applyExecution,
  authoringWorkspaceLayer,
  makeAuthoringWorkspace,
} from "../../test-support/authoring-workspace.js";

export const specification = defineSpecification({
  requirement: "cli/mcps/new/creates-inactive-workspace-content",
  title: "Creating an MCP extension leaves the connection inactive",
  statement:
    "For a free name, mcps new shall create an editable workspace manifest without an inferred distribution and a disabled declaration without modifying native configuration or claiming an existing native registration.",
  class: "functional",
  role: "experience",
  goals: ["authoring-and-creation", "workspace-intent-fidelity"],
  methods: ["example"],
  boundary: "platform",
  boundaryRationale:
    "A real workspace exposes both new files and any unintended changes to shared or private native configurations.",
  derivedFrom: ["packages/core/workspace-features/src/authoring/create/scaffolds/mcp-server.ts"],
  supersedes: ["cli/mcps/new/creates-enabled-workspace-content"],
  assumptions: [],
  openQuestions: [],
});

describe("Creating an MCP extension", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect(
    "creates the manifest and disabled declaration without activating a guessed command",
    () =>
      Effect.gen(function* () {
        const created = makeAuthoringWorkspace({ owner: "@acme", agents: ["claude-code"] });
        cleanups.push(created.cleanup);
        const existing = '{"mcpServers": {"other": {"command": "keep"}}}\n';
        created.write(".mcp.json", existing);

        const resolution = yield* Effect.gen(function* () {
          const candidate = yield* CreateExtension.prepare({
            type: "mcp-server",
            name: "review",
            owner: Option.none(),
            description: Option.some("Workspace server"),
          });
          return yield* CreateExtension.previewOrApply(candidate, applyExecution);
        }).pipe(Effect.provide(authoringWorkspaceLayer(created)));

        expect(deriveOperationOutcome(resolution), JSON.stringify(resolution)).toBe("applied");
        expect(resolution.units.flatMap((unit) => unit.artifact?.nativeLocations ?? [])).toEqual(
          [],
        );
        expect(created.read(".mcp.json")).toBe(existing);
        const manifest = Schema.decodeUnknownSync(McpServerManifestSchema)(
          JSON.parse(created.read("mcps/review/mcp.json") ?? "null"),
        );
        expect(manifest).toMatchObject({
          owner: "@acme",
          type: "mcp-server",
          name: "review",
          description: "Workspace server",
          server: {
            description: "Workspace server",
          },
        });
        expect(manifest.server.packages).toBeUndefined();
        expect(manifest.server.remotes).toBeUndefined();
        expect(created.settings()).toMatchObject({
          mcpServers: { review: { source: "workspace", enabled: false } },
        });
        expect(created.settings()).not.toHaveProperty("mcpServers.review.distribution");
      }),
  );

  it.effect.each([
    {
      agent: "claude-code",
      file: ".mcp.json",
      content: '{"mcpServers":{"review":{"command":"keep"}}}',
    },
    {
      agent: "codex",
      file: ".codex/config.toml",
      content: '[mcp_servers.review]\ncommand = "keep"\nenabled = false\n',
    },
  ])("refuses to claim a native name in $file", ({ agent, file, content }) =>
    Effect.gen(function* () {
      const created = makeAuthoringWorkspace({ owner: "@acme", agents: [agent] });
      cleanups.push(created.cleanup);
      created.write(file, content);
      const before = created.snapshot();
      const result = yield* CreateExtension.prepare({
        type: "mcp-server",
        name: "review",
        owner: Option.none(),
        description: Option.none(),
      }).pipe(Effect.provide(authoringWorkspaceLayer(created)), Effect.flip);
      expect(result).toMatchObject({ detail: expect.stringContaining("mcps import") });
      expect(created.snapshot()).toEqual(before);
    }),
  );
});
