import * as Effect from "effect/Effect";
import { expect, it } from "@effect/vitest";

import { captureHelpDoc } from "../../test-support/command-tree-test-helpers.js";
import { probeFlag } from "../../test-support/parser-probe.js";
import { toJsonHelpDoc } from "../../cli-runtime/index.js";

it.effect("names the file and inline configuration distinctly", () =>
  Effect.gen(function* () {
    const path = ["hooks", "import"];
    const help = toJsonHelpDoc(yield* captureHelpDoc(path));
    expect(help.usage).toBe("axm hooks import [flags] <directory> <extension>");
    expect(help.flags).toContainEqual(
      expect.objectContaining({
        name: "file",
        default: "hooks.json",
        description: "JSON file relative to <directory>",
      }),
    );
    expect(yield* probeFlag(path, "--file")).toBe("accepted");
    expect(yield* probeFlag(path, "--configuration")).toBe("unrecognized");
    for (const command of ["install", "configure", "test"])
      expect(yield* probeFlag(["hooks", command], "--configuration")).toBe("accepted");
  }),
);
