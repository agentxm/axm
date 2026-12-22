import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import { npmPackageHost } from "../../testing/test-helpers.js";
import { describe, it, expect } from "@effect/vitest";
import { installableExtensionTypes } from "@agentxm/extension-model/unstable/extensions/installable-types";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import {
  applyInstall,
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
  previewInstall,
} from "../../testing/install-world.js";
import { applyUninstall, uninstallRequest } from "../uninstall/test-helpers.js";
import { writeMinimalPackage } from "../../testing/local-packages.js";

const consumer = Effect.gen(function* () {
  const { workspace } = yield* Effect.acquireRelease(
    Effect.sync(() =>
      makeInstallWorld({
        installedExecutables: ["claude"],
        settings: { instructionFiles: { fileName: "AGENTS.md", gitignoreAliases: false } },
      }),
    ),
    (world) => Effect.sync(world.cleanup),
  );
  workspace.writeFile("package.json", JSON.stringify({ dependencies: { tools: "*" } }));
  workspace.writeFile(
    "node_modules/tools/package.json",
    JSON.stringify({ name: "tools", version: "1.0.0" }),
  );
  const directory = path.join(workspace.root, "node_modules/tools");
  return { workspace, directory };
});
const subject = (relative: string) => ({
  kind: "source" as const,
  source: "package:npm/tools//" + relative,
});

describe("Exact package targets", () => {
  for (const type of installableExtensionTypes) {
    it.effect(
      "selects only the " + type + " manifest and enforces execution review",
      () =>
        Effect.gen(function* () {
          const { workspace, directory } = yield* consumer;
          const source = writeMinimalPackage(path.join(directory, "manual"), type, {
            name: "review",
          });
          if (type !== "hook") writeMinimalPackage(source, "hook", { name: "sibling" });
          const request = installRequest({ type, all: false, subject: subject("manual") });
          const initial = workspace.snapshot();
          const preview = yield* workspace.provide(previewInstall(request));
          expect(deriveOperationOutcome(preview), JSON.stringify(preview)).toBe("previewed");
          expect(workspace.snapshot()).toEqual(initial);
          if (type === "hook" || type === "mcp-server") {
            const denied = yield* workspace.provide(applyInstall(request)).pipe(Effect.result);
            if (Result.isSuccess(denied))
              expect(["blocked", "failed"], JSON.stringify(denied.success)).toContain(
                deriveOperationOutcome(denied.success),
              );
            expect(workspace.snapshot()).toEqual(initial);
          }
          const applied = yield* workspace.provide(applyInstallAcceptingExecutionChanges(request));
          expect(deriveOperationOutcome(applied), JSON.stringify(applied)).toBe("applied");
          expect(workspace.readFile("axm.lock")).toContain("pkg:npm/tools@1.0.0");
          expect(workspace.readFile("axm.json")).toContain("package:npm/tools//manual");
          expect(workspace.readFile("axm.lock")).not.toContain("sibling");
          expect(workspace.readFile("axm.json")).not.toContain("sibling");
        }).pipe(Effect.scoped, Effect.provide(npmPackageHost)),
      30000,
    );
  }
  it.effect(
    "retains a shared directory until its last component is removed",
    () =>
      Effect.gen(function* () {
        const { workspace, directory } = yield* consumer;
        const source = writeMinimalPackage(path.join(directory, "manual"), "skill", {
          name: "review",
        });
        writeMinimalPackage(source, "rule", { name: "standards" });
        for (const type of ["skill", "rule"] as const) {
          const result = yield* workspace.provide(
            applyInstall(installRequest({ type, all: false, subject: subject("manual") })),
          );
          expect(deriveOperationOutcome(result), JSON.stringify(result)).toBe("applied");
        }
        expect(workspace.readFile("axm.lock").split("[[package]]")).toHaveLength(2);
        const retained = fs.realpathSync(
          path.join(workspace.root, ".claude/skills/review/SKILL.md"),
        );
        for (const [type, selector] of [
          ["rule", "standards"],
          ["skill", "review"],
        ] as const) {
          const result = yield* workspace.provide(
            applyUninstall(uninstallRequest({ type, selector })),
          );
          expect(deriveOperationOutcome(result), JSON.stringify(result)).toBe("applied");
          expect(fs.existsSync(retained)).toBe(type === "rule");
          expect(fs.existsSync(path.join(source, "skill.json"))).toBe(true);
        }
      }).pipe(Effect.scoped, Effect.provide(npmPackageHost)),
    30000,
  );
  it.effect(
    "checks each Pack constraint against the embedded component release",
    () =>
      Effect.gen(function* () {
        const { workspace, directory } = yield* consumer;
        writeMinimalPackage(path.join(directory, "skills/review"), "skill", { name: "review" });
        const request = installRequest({
          type: "pack",
          all: false,
          subject: subject("packs/team"),
        });
        const setConstraint = (constraint: string) =>
          workspace.writeFile(
            "node_modules/tools/packs/team/pack.json",
            JSON.stringify({
              type: "pack",
              owner: "@acme",
              name: "team",
              version: "1.0.0",
              description: "A team",
              dependencies: { "@acme/skills/review": constraint },
            }),
          );
        setConstraint("^2.0.0");
        const initial = workspace.snapshot();
        const blocked = yield* workspace.provide(applyInstall(request)).pipe(Effect.result);
        if (Result.isSuccess(blocked))
          expect(["blocked", "failed"], JSON.stringify(blocked)).toContain(
            deriveOperationOutcome(blocked.success),
          );
        expect(workspace.snapshot()).toEqual(initial);
        setConstraint("^1.0.0");
        const installed = yield* workspace.provide(applyInstall(request));
        expect(deriveOperationOutcome(installed), JSON.stringify(installed)).toBe("applied");
        expect(workspace.readFile("axm.lock")).toContain("skills/review");
        expect(workspace.exists(".claude/skills/review/SKILL.md")).toBe(true);
      }).pipe(Effect.scoped, Effect.provide(npmPackageHost)),
    30000,
  );
  it.effect("discloses the complete root and refuses nested installations", () =>
    Effect.gen(function* () {
      const { workspace } = yield* consumer;
      workspace.writeFile("node_modules/tools/SKILL.md", "---\nname: review\n---\nReview.");
      const request = installRequest({ type: "skill", all: false, subject: subject(".") });
      const plan = yield* workspace.provide(previewInstall(request));
      expect(JSON.stringify(plan)).toContain('"entries":2');
      workspace.writeFile("node_modules/tools/node_modules/extra/package.json", "{}");
      const before = workspace.snapshot();
      const denied = yield* workspace.provide(applyInstall(request)).pipe(Effect.result);
      expect(Result.isFailure(denied)).toBe(true);
      expect(workspace.snapshot()).toEqual(before);
    }).pipe(Effect.scoped, Effect.provide(npmPackageHost)),
  );
  it.effect("retains only selected assets with executable modes and internal links", () =>
    Effect.gen(function* () {
      const { workspace, directory } = yield* consumer;
      const selected = writeMinimalPackage(
        path.join(directory, "manual"),
        "skill",
        { name: "review" },
        { "src/actions/run": "tool" },
      );
      fs.chmodSync(path.join(selected, "src/actions/run"), 0o755);
      fs.symlinkSync("actions/run", path.join(selected, "src/start"));
      const installed = yield* workspace.provide(
        applyInstall(installRequest({ all: false, subject: subject("manual") })),
      );
      expect(deriveOperationOutcome(installed), JSON.stringify(installed)).toBe("applied");
      const native = path.join(workspace.root, ".claude/skills/review/start");
      expect(fs.readlinkSync(native)).toBe("actions/run");
      expect(fs.statSync(native).mode & 0o111).toBe(0o111);
    }).pipe(Effect.scoped, Effect.provide(npmPackageHost)),
  );
});
