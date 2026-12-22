import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { afterEach } from "vitest";

import { makeSpecWorkspace } from "../../test-support/install-harness.js";
import { PlanWireDocumentSchema } from "../../test-support/plan-wire-document.js";
import { handleUpdate } from "./handler.js";
import { handleWorkspaceUpdate } from "./workspace-update-handler.js";

const decode = Schema.decodeUnknownEffect(Schema.fromJsonString(PlanWireDocumentSchema));

describe("Inline MCP connections stay outside extension updates", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect.each(["human", "machine"] as const)("reports the selection in %s output", (kind) =>
    Effect.gen(function* () {
      const workspace = makeSpecWorkspace({
        settings: {
          agents: ["codex"],
          owner: "@acme",
          mcps: {
            local: { connection: { transport: "stdio", command: "example" } },
            disabled: { connection: { transport: "stdio", command: "example" }, enabled: false },
          },
        },
        screen: { kind, columns: 120 },
        flags: { json: kind === "machine" },
      });
      cleanups.push(workspace.cleanup);
      const run = (preview: boolean, reinstall: boolean, names?: ReadonlyArray<string>) =>
        Effect.gen(function* () {
          workspace.streams?.log.splice(0);
          const before = workspace.snapshotContent(".");
          if (names === undefined) {
            yield* workspace.provide(handleUpdate({ source: Option.none(), preview, reinstall }));
          } else {
            yield* workspace.provide(
              handleWorkspaceUpdate({
                planName: "Update MCP extensions",
                flags: { preview, reinstall },
                selector: { resourceType: "mcp-server", source: Option.none(), nameFilters: names },
              }),
            );
          }
          expect(workspace.snapshotContent(".")).toEqual(before);
          const output = workspace.streams?.lines("stdout").join("\n") ?? "";
          const progress = workspace.streams?.lines("stderr").join("\n") ?? "";
          expect(progress).not.toMatch(/mcps\/(local|disabled)|mcp-server:(local|disabled)/u);
          return { output, progress };
        });

      for (const preview of [true, false]) {
        for (const names of [undefined, [], ["*"], ["local"], ["disabled"]]) {
          const name = names?.[0];
          const reinstall = names?.[0] === "disabled" || names?.length === 0;
          const { output, progress } = yield* run(preview, reinstall, names);
          expect(progress).not.toContain("configured-update:");
          if (kind === "machine") {
            const document = yield* decode(output);
            expect(document).toMatchObject({
              ok: true,
              outcome: "no-op",
              result: { units: [], counts: { total: 0 } },
            });
            if (preview) expect(document.result.proposalCounts?.notApplicable).toBe(0);
          }
          const text = output.replace(/\s+/gu, " ");
          if (name === "local" || name === "disabled") {
            expect(text).toContain(`mcps/${name} is configured directly in axm.json`);
            expect(text).toContain(`no extension to ${reinstall ? "reinstall" : "update"}`);
            expect(text).toContain("Edit axm.json and run axm sync");
          } else {
            expect(text).not.toMatch(/mcps\/local|mcps\/disabled|not updated|not reinstalled/u);
          }
        }
      }
      const settings = workspace.readSettingsRecord();
      workspace.writeSettings({
        ...settings,
        mcpServers: {
          local: { connection: { transport: "stdio", command: "example" } },
          packaged: { source: "workspace" },
        },
      });
      for (const preview of [true, false]) {
        const { output } = yield* run(preview, false, ["local", "packaged"]);
        expect(output).toContain("mcps/local is configured directly in axm.json");
        if (kind === "machine") {
          const { result } = yield* decode(output);
          expect(result.counts.total).toBe(1);
          expect(result.units.map((unit) => unit.id)).toEqual(["mcp-server:packaged"]);
        } else {
          expect(output).toContain("1 unchanged");
        }
      }
    }),
  );
});
