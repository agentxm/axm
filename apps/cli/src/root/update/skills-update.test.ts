/**
 * `axm skills update` is `axm update` narrowed to skills: the route passes the
 * names it parsed to the configured sweep, so a named update touches only the
 * skills it names. What an update decides belongs to the update
 * specifications.
 */

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Deferred from "effect/Deferred";
import * as Fiber from "effect/Fiber";
import * as TestClock from "effect/testing/TestClock";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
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
    planName: "Update skills",
    flags: { preview: args.preview },
    selector: {
      resourceType: "skill",
      source: Option.none(),
      nameFilters: args.names,
    },
  });

const installSkill = (source: string, name?: string) =>
  handleInstall({
    type: Option.none(),
    source: Option.some(source),
    selectors: name === undefined ? {} : { skill: [name] },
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

  it.effect("shows the pending HTTP file check before the publisher responds", () =>
    Effect.gen(function* () {
      const pending = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      let checking = false;
      const workspace = makeSpecWorkspace({
        settings: { agents: ["claude-code"] },
        screen: { kind: "human", stdoutIsTTY: true, stderrIsTTY: true, columns: 96 },
        httpClient: HttpClient.make((request, url) =>
          Effect.gen(function* () {
            if (url.pathname.endsWith("/index.json"))
              return HttpClientResponse.fromWeb(
                request,
                Response.json({ skills: [{ name: "review", files: ["SKILL.md", "guide.md"] }] }),
              );
            if (checking) {
              yield* Deferred.succeed(pending, undefined);
              yield* Deferred.await(release);
            }
            return HttpClientResponse.fromWeb(
              request,
              new Response("---\nname: review\n---\n# Review\n"),
            );
          }),
        ),
      });
      cleanups.push(workspace.cleanup);
      yield* workspace.provide(
        installSkill(
          "https://publisher.example.test/.well-known/skills/index.json#skill=review",
          "review",
        ),
      );
      const screen = workspace.streams;
      if (!screen) throw new Error("Missing terminal");
      screen.log.length = 0;
      checking = true;
      const update = yield* workspace
        .provide(handleUpdate({ source: Option.none(), reinstall: false, preview: true }))
        .pipe(Effect.forkScoped);
      yield* Deferred.await(pending);
      yield* TestClock.adjust(499);
      expect(screen.lines("stderr").join("")).not.toContain("HTTP files");
      yield* TestClock.adjust(1);
      const activity = screen.lines("stderr").join("");
      expect(activity).toMatch(/HTTP files.*skills\/review.*0.*2.*files/u);
      expect(activity).not.toContain("publisher.example.test");
      expect(screen.lines("stdout")).toEqual([]);
      yield* Deferred.succeed(release, undefined);
      yield* Fiber.join(update);
      const writes = screen.log.length;
      yield* TestClock.adjust(500);
      expect(screen.log).toHaveLength(writes);
      expect(screen.lines("stdout").join("")).toContain("unchanged");
    }).pipe(Effect.scoped),
  );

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
            expect(stdout).toContain("Nothing to update");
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
          expect(stdout).toContain("Nothing to update");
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
          expect(result.units[0]?.agentOutputStatuses).toBeUndefined();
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
