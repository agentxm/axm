import * as Schema from "effect/Schema";
import { expect, expectTypeOf, it } from "vitest";
import { registryTransition, RegistryTransitionSchema } from "../index.js";

it("a visibility change keeps its action and states in the non-restorable receipt", () => {
  const acknowledgement = {
    action: "visibility-set",
    registry: "https://registry.example.test",
    fqn: "@owner/skills/review",
    disposition: "changed",
    revision: "r2",
    before: "private",
    after: "public",
    message: "Published the review skill",
  } as const;
  const receipt = registryTransition(acknowledgement);
  expectTypeOf(receipt.action).toEqualTypeOf<"visibility-set">();
  expectTypeOf(receipt.restorable).toEqualTypeOf<false>();
  expectTypeOf({ ...acknowledgement, after: null }).not.toExtend<
    Parameters<typeof registryTransition>[0]
  >();
  expect(Schema.decodeUnknownSync(RegistryTransitionSchema)(receipt)).toEqual({
    ...acknowledgement,
    contract: "registry-transition-v1",
    restorable: false,
  });
});
