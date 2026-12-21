import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import * as NodeServices from "@effect/platform-node/NodeServices";

import { LOCAL_VERSION, TARGET_VERSION, runUpgradeTrial } from "../testing.js";

describe("Upgrade preview purity", () => {
  it.effect("a previewed upgrade touches neither the installer nor its persistent records", () =>
    Effect.gen(function* () {
      const run = yield* runUpgradeTrial({ preview: true });

      expect(run.calls).toEqual([]);
      expect(run.installMetaWrites).toEqual([]);
      expect(run.updateCheckWrites).toEqual([]);
      expect(run.assessment).toMatchObject({
        outcome: "previewed",
        disposition: "previewed",
        ownership: { method: "homebrew" },
        local: { version: LOCAL_VERSION },
        target: { version: TARGET_VERSION },
        mutation: { state: "not-attempted" },
        verification: { state: "not-attempted" },
        commands: [],
        details: { messages: ["Would run brew upgrade agentxm/tap/axm"] },
      });
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("the same request without preview writes the records the preview left alone", () =>
    Effect.gen(function* () {
      const run = yield* runUpgradeTrial();

      expect(run.calls.length).toBeGreaterThan(0);
      expect(run.installMetaWrites).toEqual([expect.objectContaining({ method: "homebrew" })]);
      expect(run.updateCheckWrites).toEqual([{ version: TARGET_VERSION }]);
      expect(run.assessment).toMatchObject({ disposition: "upgraded" });
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("a previewed refused downgrade reports the refusal and still changes nothing", () =>
    Effect.gen(function* () {
      const run = yield* runUpgradeTrial({
        preview: true,
        reinstall: true,
        requestedVersion: "0.0.1",
      });

      expect(run.calls).toEqual([]);
      expect(run.installMetaWrites).toEqual([]);
      expect(run.updateCheckWrites).toEqual([]);
      expect(run.assessment).toMatchObject({
        outcome: "failed",
        disposition: "downgrade-refused",
        local: { version: LOCAL_VERSION, relation: "local-newer" },
        target: { version: "0.0.1" },
        mutation: { state: "not-attempted" },
      });
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
