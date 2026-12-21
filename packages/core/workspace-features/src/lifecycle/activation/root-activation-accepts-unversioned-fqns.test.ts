import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";

import { installableExtensionTypes } from "@agentxm/extension-model/unstable/extensions/installable-types";
import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions";
import { EnableExtension, resolveRootActivationIntent } from "../index.js";
import { previewActivation, workspaceWithAuthoredExtension } from "./test-helpers.js";

describe("Root activation identity", () => {
  for (const type of installableExtensionTypes)
    it.effect(type, () => {
      const fixture = workspaceWithAuthoredExtension({ type, name: "example", enabled: false });
      const fqn = `@acme/${toExtensionTypePlural(type)}/example`;
      return fixture
        .provide(
          Effect.gen(function* () {
            expect(Result.getOrThrow(resolveRootActivationIntent(fqn))).toMatchObject({
              type,
              name: "example",
              owner: "@acme",
              fqn,
            });
            const before = fixture.snapshot();
            const preview = yield* previewActivation({ type, name: fqn, enabled: true });
            expect(preview._tag).not.toBe("Unchanged");
            if (preview._tag !== "Unchanged") expect(preview.outcome).toBe("previewed");
            expect(fixture.snapshot()).toEqual(before);
            const mismatch = yield* Effect.result(
              EnableExtension.prepare({
                type,
                name: `@outsider/${toExtensionTypePlural(type)}/example`,
              }),
            );
            if (Result.isSuccess(mismatch)) {
              expect(mismatch.success).toMatchObject({ _tag: "Unchanged" });
            } else {
              expect(mismatch.failure).toMatchObject({ category: "not_found" });
            }
            expect(fixture.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(fixture.cleanup)));
    });

  it.each([
    "example",
    "./example",
    "@acme/widgets/example",
    "@acme/skills/example@1.0.0",
    "@acme/skills/example@^1.0.0",
    "@acme/skills/example@",
  ])("rejects %s as usage without workspace services", (input) => {
    const failure = resolveRootActivationIntent(input).pipe(Result.flip, Result.getOrThrow);
    expect(failure).toMatchObject({
      category: "usage",
      detail: expect.stringContaining("unversioned extension FQN"),
    });
  });
});
