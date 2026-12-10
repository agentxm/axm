import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as PlatformError from "effect/PlatformError";
import { ConfiguredAgentOutcomesProviderLive } from "@agentxm/workspace-kernel/reconciliation/live";
import { StepFailureConversionTest } from "@agentxm/workspace-kernel/reconciliation/testing";
import { WorkspaceRecords } from "@agentxm/workspace-kernel/workspace-state";
import { LocalInspection } from "../index.js";
import { buildInventoryDocument } from "../inventory-document.js";
import { inspectInventory } from "../inventory-inspection.js";
import { makeInstalledWorkspace } from "../test-support/installed-workspace.js";
import { knowledgeDocument } from "../testing.js";
import { workspaceContentQuery } from "@agentxm/workspace-kernel/workspace-state";

/**
 * A workspace with one Knowledge bundle authored in place, with the
 * production Knowledge manager selecting discovery contributors for the
 * configured agent. Instruction files stay off so the query performs no
 * capability probe that would end its observation phase.
 */
const makeKnowledgeWorkspace = () => {
  const agents = ["claude-code"];
  const workspace = makeInstalledWorkspace({ agents });
  const writeFile = (relative: string, content: string) => {
    const target = path.join(workspace.root, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  };
  writeFile(
    "axm.json",
    JSON.stringify({
      agents,
      owner: "@acme",
      instructionFiles: false,
      knowledgeConfig: { instructions: true },
      knowledge: { platform: { source: "workspace", enabled: true } },
    }),
  );
  writeFile(
    "knowledge/platform/knowledge.json",
    JSON.stringify({
      owner: "@acme",
      type: "knowledge",
      name: "platform",
      version: "1.0.0",
      description: "Fixture Knowledge bundle",
      format: { name: "okf", version: "0.2" },
      bundleRoot: "src",
    }),
  );
  writeFile(
    "knowledge/platform/src/index.md",
    '---\nokf_version: "0.2"\n---\n# Platform\n\n[Guide](guide.md)\n',
  );
  writeFile("knowledge/platform/src/guide.md", knowledgeDocument("# Guide\n"));
  return {
    ...workspace,
    guidePath: path.join(workspace.root, "knowledge", "platform", "src", "guide.md"),
    provide: <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      workspace.provide(
        effect.pipe(
          Effect.provide(
            Layer.provideMerge(ConfiguredAgentOutcomesProviderLive, StepFailureConversionTest),
          ),
        ),
      ),
  };
};

describe("Local inspection of Knowledge bundles", () => {
  it.effect("reports an uninspectable package as partial rather than counted", () => {
    const workspace = makeKnowledgeWorkspace();
    return workspace
      .provide(
        Effect.gen(function* () {
          const base = yield* FileSystem.FileSystem;
          // The content view reads each file by its resolved path; a direct
          // inspection reads it by the spelling it was given.
          const unreadable = new Set([workspace.guidePath, fs.realpathSync(workspace.guidePath)]);
          const denied = FileSystem.make({
            ...base,
            readFile: (file) =>
              unreadable.has(file)
                ? Effect.fail(
                    PlatformError.systemError({
                      _tag: "PermissionDenied",
                      module: "FileSystem",
                      method: "readFile",
                      pathOrDescriptor: file,
                    }),
                  )
                : base.readFile(file),
          });

          const show = yield* LocalInspection.query({
            selection: { kind: "all" },
            types: ["knowledge"],
          }).pipe(Effect.provideService(FileSystem.FileSystem, denied));
          expect(show.items).toHaveLength(1);
          expect(show.items[0]).not.toHaveProperty("knowledge");

          const inventory = yield* workspaceContentQuery("capture")(
            Effect.gen(function* () {
              const raw = yield* (yield* WorkspaceRecords).getInventory({ types: ["knowledge"] });
              return yield* buildInventoryDocument(yield* inspectInventory(raw));
            }),
          ).pipe(Effect.provideService(FileSystem.FileSystem, denied));
          const inspection = inventory.items[0]?.inspection;
          expect(inspection).not.toHaveProperty("knowledge");
          expect(inspection?.state).toBe("partial");
        }),
      )
      .pipe(Effect.ensuring(Effect.sync(workspace.cleanup)));
  });
});
