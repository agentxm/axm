import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { collectHelpFiles } from "./test-support/command-tree-test-helpers.js";
import { MACHINE_OUTPUT_CONTRACT_ROWS } from "./machine-output-contracts.js";

const sorted = (values: Iterable<string>): ReadonlyArray<string> => [...values].sort();

describe("machine-output contract register", () => {
  it.effect("classifies every registered command path exactly once", () =>
    Effect.gen(function* () {
      const helpFiles = yield* collectHelpFiles();
      const registeredPaths = sorted(helpFiles.keys());
      const contractPaths = sorted(MACHINE_OUTPUT_CONTRACT_ROWS.map((row) => row.path));

      expect(contractPaths).toStrictEqual(registeredPaths);
      expect(new Set(contractPaths).size).toBe(contractPaths.length);
    }),
  );
});
