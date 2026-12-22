import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { packageMetadataEcosystems } from "@agentxm/workspace-features/sharing";
import { captureHelpDoc } from "../../test-support/command-tree-test-helpers.js";
import { probeFlag, parseInvocation } from "../../test-support/parser-probe.js";
import { toJsonHelpDoc } from "../../cli-runtime/index.js";

describe("Share selection grammar", () => {
  it.effect("exposes one supported ecosystem choice and no directory", () =>
    Effect.gen(function* () {
      const help = toJsonHelpDoc(yield* captureHelpDoc(["share"]));
      expect(help.args ?? []).toEqual([]);
      expect(help.usage).toBe("axm share [flags]");
      const ecosystem = help.flags.find((flag) => flag.name === "ecosystem");
      expect(ecosystem?.required).toBe(false);
      expect(ecosystem?.variadic).toBeUndefined();
      expect(ecosystem?.choices?.map(({ value }) => value)).toEqual(packageMetadataEcosystems);
      expect(yield* probeFlag(["share"], "--ecosystem")).toBe("accepted");
    }),
  );
  it.effect("discover takes its directory only through the global selector", () =>
    Effect.gen(function* () {
      const help = toJsonHelpDoc(yield* captureHelpDoc(["discover"]));
      expect(help.flags.find((flag) => flag.name === "community")?.description).toContain(
        "real name and version",
      );
      yield* parseInvocation(["discover", "--community", "widgets", "--community", "npm:tools"]);
      expect(help.args ?? []).toEqual([]);
    }),
  );
});
