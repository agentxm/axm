import { expect, expectTypeOf, it } from "vitest";

import {
  TEST_PURPOSES,
  classifyTestPurpose,
  isTestPurpose,
  type TestPurpose,
} from "./test-purpose.js";

it("recognizes platform-specific suites and rejects unknown purpose labels", () => {
  expect(
    [
      "contract.spec.ts",
      "smoke.e2e.test.ts",
      "smoke.windows.e2e.test.ts",
      "smoke.keychain.e2e.test.ts",
      "spec.test.ts",
    ].map(classifyTestPurpose),
  ).toEqual(["specification", "e2e", "e2e", "e2e", "test"]);

  const labels: ReadonlyArray<unknown> = [...TEST_PURPOSES, "unlabelled", null];
  const known = labels.filter(isTestPurpose);
  expectTypeOf(known).toEqualTypeOf<Array<TestPurpose>>();
  expectTypeOf<"unlabelled">().not.toExtend<TestPurpose>();
  expect(known).toEqual(["specification", "e2e", "test"]);
});
