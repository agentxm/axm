import { observeSettingsPublications } from "../test-support/settings-publications.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import { defineSpecification } from "@agentxm/specification-metadata";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import { applyExecution, makeAuthoringWorkspace } from "../test-support/authoring-workspace.js";
import {
  NATIVE_MCP_FILES,
  NATIVE_MCP_KEY,
  importedRemote,
  nativeMcpDiscovery,
  readImportedMcpDeclaration,
  readNativeMcpServers,
  writeNativeRemoteMcp,
} from "../test-support/native-mcp.js";
import { ImportNativeExtension } from "./import-native-extension.js";

export const specification = defineSpecification({
  requirement: "cli/mcps/import/extension-enablement-is-explicit",
  title: "Imported extensions are enabled only by an explicit request",
  statement:
    "The --enable option of mcps import shall enable the converted extension when supplied and leaving it disabled when omitted.",
  class: "functional",
  role: "experience",
  goals: ["authoring-and-creation", "workspace-intent-fidelity"],
  boundary: "platform",
  boundaryRationale:
    "Activation is carried on the conversion request and settled by the import use case: a real project directory shows the persisted declaration and the native configurations the conversion reconciled, without a built binary.",
  methods: ["example", "decision-table"],
  derivedFrom: [
    "apps/cli/src/root/mcps/import.ts",
    "apps/cli-e2e/src/mcp-adoption-and-import-are-distinct.spec.ts",
    "apps/cli-e2e/src/fork-import.e2e.test.ts",
    "cli/mcps/projects-to-every-configured-agent",
  ],
  supersedes: ["cli/mcps/import/package-enablement-is-explicit"],
  assumptions: [],
  openQuestions: [],
});

describe("Opt-in activation of an imported MCP extension", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  for (const enabled of [false, true])
    it.effect(
      `persists ${enabled ? "enabled" : "disabled"} authored state and reconciles native entries`,
      () =>
        Effect.gen(function* () {
          const created = makeAuthoringWorkspace({
            owner: "@acme",
            agents: ["claude-code", "cursor"],
          });
          cleanups.push(created.cleanup);
          for (const relative of NATIVE_MCP_FILES) writeNativeRemoteMcp(created, relative);
          expect(readNativeMcpServers(created)[NATIVE_MCP_KEY]).toEqual(importedRemote);

          const observed = observeSettingsPublications(created);
          const resolution = yield* Effect.gen(function* () {
            const candidate = yield* ImportNativeExtension.prepare({
              type: "mcp-server",
              target: "@acme/mcps/context",
              enable: enabled,
              discovery: nativeMcpDiscovery(created),
            });
            return yield* ImportNativeExtension.previewOrApply(candidate, applyExecution);
          }).pipe(Effect.scoped, Effect.provide(observed.layer));

          expect(deriveOperationOutcome(resolution), JSON.stringify(resolution)).toBe("applied");
          expect(created.exists("mcps/context/mcp.json")).toBe(true);
          expect(observed.publications).toHaveLength(1);
          expect(observed.publications[0]).toMatchObject({
            locked: true,
            state: { mcpServers: { context: { source: "workspace" } } },
          });
          for (const text of observed.lockedReads) {
            const entry = JSON.parse(text).mcpServers?.context;
            if (entry !== undefined) expect(entry.enabled ?? true).toBe(enabled);
          }
          const nativeLocations = resolution.units.flatMap(
            (unit) => unit.artifact?.nativeLocations ?? [],
          );
          expect(nativeLocations).toHaveLength(2);
          expect(
            nativeLocations.every((native) =>
              enabled
                ? native.state === "created" || native.state === "updated"
                : native.state === "removed",
            ),
          ).toBe(true);
          if (!enabled) {
            expect(nativeLocations.map((native) => native.address)).toEqual(
              expect.arrayContaining(
                NATIVE_MCP_FILES.map((file) => ({
                  kind: "key-path",
                  path: created.root + "/" + file,
                  keys: ["mcpServers", NATIVE_MCP_KEY],
                })),
              ),
            );
          }
          expect(readImportedMcpDeclaration(created)).toEqual({ source: "workspace", enabled });
          for (const relative of NATIVE_MCP_FILES) {
            const servers = readNativeMcpServers(created, relative);
            expect(servers, relative).not.toHaveProperty(NATIVE_MCP_KEY);
            if (enabled) expect(servers["context"], relative).toMatchObject(importedRemote);
            else expect(servers, relative).not.toHaveProperty("context");
          }
        }),
    );
});
