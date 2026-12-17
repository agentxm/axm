/**
 * `axm skills update` is `axm update` narrowed to skills: the route passes the
 * names it parsed to the configured sweep, so a named update touches only the
 * skills it names. What an update decides belongs to the update
 * specifications.
 */

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as path from "node:path";
import { afterEach } from "vitest";

import { makeFileRegistry } from "@agentxm/registry-client/testing";

import { handleInstall } from "../install/handler.js";
import { handleUpdate } from "./handler.js";
import { handleWorkspaceUpdate } from "./workspace-update-handler.js";
import { PlanWireDocumentSchema } from "../../test-support/plan-wire-document.js";
import { makeSpecWorkspace } from "../../test-support/install-harness.js";
import { expectPreviewedPlanResult, planResultUnits } from "../../test-support/test-helpers.js";

const REVIEW = "code-review";
const TRIAGE = "triage";

const skillsUpdate = (args: { readonly names: ReadonlyArray<string>; readonly preview: boolean }) =>
  handleWorkspaceUpdate({
    type: Option.some("skill"),
    planName: "Update skills",
    planDescription: Option.some("Update configured skills"),
    flags: { preview: args.preview },
    selector: {
      resourceType: "skill",
      source: Option.none(),
      nameFilters: args.names,
    },
  });

const installSkill = (fqn: string) =>
  handleInstall({
    type: Option.none(),
    source: Option.some(fqn),
    selectors: {},
    all: false,
    preview: false,
    bind: [],
    bindEnv: [],
    localName: Option.none(),
    bundled: false,
  });

describe("configured update routes", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect.each(["human", "machine"] as const)(
    "%s output agrees on workspace-authored entries in root preview and apply",
    (kind) =>
      Effect.gen(function* () {
        const workspace = makeSpecWorkspace({
          screen: { kind },
          flags: { json: kind === "machine" },
          settings: {
            skills: { review: "workspace" },
            knowledge: { handbook: "workspace" },
            packs: { toolkit: "workspace" },
          },
        });
        cleanups.push(workspace.cleanup);
        for (const preview of [true, false]) {
          workspace.streams?.log.splice(0);
          yield* handleUpdate({ source: Option.none(), reinstall: false, preview }).pipe(
            Effect.provide(workspace.layer),
          );
          const stdout = workspace.streams?.lines("stdout").join("\n") ?? "";
          if (kind === "human") {
            expect(stdout).toContain("No resolution changes");
            expect(stdout).toContain("3 unchanged");
            expect(stdout).not.toMatch(/pending|would update|already (current|up to date)/iu);
            continue;
          }
          const { mode, outcome, result } = yield* Schema.decodeUnknownEffect(
            Schema.fromJsonString(PlanWireDocumentSchema),
          )(stdout);
          expect(mode).toBe(preview ? "preview" : "apply");
          expect(outcome).toBe(preview ? "previewed" : "no-op");
          expect(result.changedMemberCount).toBe(0);
          if (preview)
            expect(result.proposalCounts).toMatchObject({ changing: 0, unchanged: 3, unknown: 0 });
          else expect(result.counts).toMatchObject({ committed: 0, unchanged: 3 });
          expect(result.units.map((unit) => unit.id).sort()).toEqual([
            "knowledge:handbook",
            "pack:toolkit",
            "skill:review",
          ]);
          for (const unit of result.units) {
            expect(unit).toMatchObject({
              state: preview ? "ready" : "unchanged",
              proposal: "unchanged",
            });
            expect(unit.artifact).toBeUndefined();
          }
          expect(result.nativeLocations).toEqual([]);
        }
      }),
  );

  it.effect.each([
    { kind: "human", preview: true },
    { kind: "human", preview: false },
    { kind: "machine", preview: true },
    { kind: "machine", preview: false },
  ] as const)(
    "$kind update with preview=$preview limits unchanged claims to the selected resolution",
    ({ kind, preview }) =>
      Effect.gen(function* () {
        const registry = makeFileRegistry();
        cleanups.push(registry.cleanup);
        registry.writeSkill(REVIEW, [{ version: "1.0.0", body: "First guidance." }]);
        const workspace = makeSpecWorkspace({
          screen: { kind },
          flags: { json: kind === "machine" },
          settings: { sources: [registry.source] },
        });
        cleanups.push(workspace.cleanup);
        yield* installSkill(`@acme/skills/${REVIEW}`).pipe(Effect.provide(workspace.layer));
        const link = `.claude/skills/${REVIEW}`;
        expect(workspace.exists(link)).toBe(true);
        workspace.files.remove(path.join(workspace.root, link));

        workspace.streams?.log.splice(0);
        yield* skillsUpdate({ names: [REVIEW], preview }).pipe(Effect.provide(workspace.layer));
        const stdout = workspace.streams?.lines("stdout").join("\n") ?? "";
        expect(workspace.exists(link)).toBe(false);
        if (kind === "human") {
          expect(stdout).toContain("No resolution changes");
          expect(stdout).not.toMatch(/already (current|up to date)/iu);
        } else {
          const { outcome, result } = yield* Schema.decodeUnknownEffect(
            Schema.fromJsonString(PlanWireDocumentSchema),
          )(stdout);
          expect(outcome).toBe(preview ? "previewed" : "no-op");
          expect(result.units).toMatchObject([
            {
              state: preview ? "ready" : "unchanged",
              proposal: "unchanged",
              artifact: { change: "unchanged" },
              message: "Resolution unchanged",
            },
          ]);
          expect(result.units[0]?.agentOutcomes).toBeUndefined();
          expect(result.agentCoverage).toBeUndefined();
          expect(result.nativeLocations).toEqual([]);
        }
      }),
  );

  it.effect("positional names narrows the sweep to the installed skill", () =>
    Effect.gen(function* () {
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      registry.writeSkill(REVIEW, [{ version: "1.0.0", body: "First guidance." }]);
      registry.writeSkill(TRIAGE, [{ version: "1.0.0", body: "First triage." }]);
      const workspace = makeSpecWorkspace({
        machine: true,
        flags: { json: true },
        settings: { sources: [registry.source] },
      });
      cleanups.push(workspace.cleanup);
      yield* installSkill(`@acme/skills/${REVIEW}`).pipe(Effect.provide(workspace.layer));
      yield* installSkill(`@acme/skills/${TRIAGE}`).pipe(Effect.provide(workspace.layer));
      registry.writeSkill(REVIEW, [
        { version: "1.0.0", body: "First guidance." },
        { version: "2.0.0", body: "Second guidance." },
      ]);
      registry.writeSkill(TRIAGE, [
        { version: "1.0.0", body: "First triage." },
        { version: "2.0.0", body: "Second triage." },
      ]);
      workspace.rendererState.results.splice(0);

      yield* skillsUpdate({ names: [REVIEW], preview: true }).pipe(Effect.provide(workspace.layer));

      const result = expectPreviewedPlanResult(workspace.rendererState.results[0], {
        planName: "Update skills",
        totalSteps: 1,
      });
      expect(planResultUnits(result)).toEqual([
        expect.objectContaining({ label: `skills/${REVIEW}`, state: "ready" }),
      ]);
    }),
  );
});
