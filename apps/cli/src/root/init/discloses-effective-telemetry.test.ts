import { snapshotTree } from "@agentxm/test-support";

import { WorkspaceInitializationInteraction } from "@agentxm/workspace-features/configuration";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { afterEach } from "vitest";
import { TestFlagsLayer } from "../../cli-flags/index.js";
import { makeTestScreen } from "../../test-support/test-screen.js";
import { makeSetupSpecContext } from "../../test-support/setup-harness.js";
import { WorkspaceInitializationInteractionLive } from "../../workspace-initialization-interaction-live.js";
import { handleInit } from "../init.js";

const all = {
  label: "full consent",
  environment: { AXM_TELEMETRY: "1", DO_NOT_TRACK: "", DISABLE_TELEMETRY: "" },
  notice: "Telemetry: all.",
};
const errorsOnly = {
  label: "limited consent",
  environment: { AXM_TELEMETRY: "errors", DO_NOT_TRACK: "", DISABLE_TELEMETRY: "" },
  notice: "Telemetry: errors only.",
};
const off = {
  label: "an unrecognized value",
  environment: { AXM_TELEMETRY: "off", DO_NOT_TRACK: "", DISABLE_TELEMETRY: "" },
  notice: "Telemetry: off.",
};
const doNotTrackPrecedence = {
  label: "a standard opt-out",
  environment: { AXM_TELEMETRY: "1", DO_NOT_TRACK: "1", DISABLE_TELEMETRY: "" },
  notice: "Telemetry: off.",
};
const cases = [all, errorsOnly, off, doNotTrackPrecedence];

describe("Early telemetry disclosure", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });
  // Preview and confirmation resolve the mode through the same notice
  // function; confirmation carries every mode, preview an enabled mode and the
  // precedence override.
  it.effect.each([all, doNotTrackPrecedence])(
    "preview discloses $notice for $label",
    ({ environment, notice }) => {
      const context = makeSetupSpecContext({ environment });
      cleanups.push(context.cleanup);
      const before = snapshotTree(context.root);
      return context.provide(
        Effect.gen(function* () {
          yield* handleInit({ scope: "project", agents: ["claude-code"], preview: true });
          expect(JSON.stringify(context.rendererState.docs)).toContain(notice);
          expect(snapshotTree(context.root)).toEqual(before);
          expect(context.exists("axm.json")).toBe(false);
        }),
      );
    },
  );
  it.effect.each(cases)("confirmation discloses $notice for $label", ({ environment, notice }) => {
    const renderer = makeTestScreen();
    const layer = WorkspaceInitializationInteractionLive.pipe(Layer.provide(renderer.layer));
    return Effect.gen(function* () {
      const interaction = yield* WorkspaceInitializationInteraction;
      yield* interaction.confirmSetupPlan(1);
      const output = renderer.state.docs.map(({ doc }) => doc).join("");
      expect(output.split(notice)).toHaveLength(2);
      expect(output).toContain("Initialize workspace");
      expect(output.indexOf(notice)).toBeLessThan(output.indexOf("Initialize workspace"));
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          layer,
          TestFlagsLayer({ nonInteractive: false }),
          ConfigProvider.layer(ConfigProvider.fromEnvRecord(environment)),
        ),
      ),
    );
  });
});
