/**
 * `axm skills update` is `axm update` narrowed to skills: the route passes the
 * names it parsed to the configured sweep, so a named update touches only the
 * skills it names. What an update decides belongs to the update
 * specifications.
 */

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { afterEach } from "vitest";

import { makeFileRegistry } from "@agentxm/registry-client/testing";

import { handleInstall } from "../install/handler.js";
import { handleWorkspaceUpdate } from "./workspace-update-handler.js";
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

describe("skills update route", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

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

      const result = expectPreviewedPlanResult(workspace.rendererState.results[0]?.data, {
        planName: "Update skills",
        totalSteps: 1,
      });
      expect(planResultUnits(result)).toEqual([
        expect.objectContaining({ label: `skills/${REVIEW}`, state: "ready" }),
      ]);
    }),
  );
});
