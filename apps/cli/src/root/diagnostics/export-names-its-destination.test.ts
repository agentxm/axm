import * as Effect from "effect/Effect";
import { expect, it } from "@effect/vitest";

import { captureHelpDoc } from "../../test-support/command-tree-test-helpers.js";
import { toJsonHelpDoc } from "../../cli-runtime/index.js";

it.effect("exposes an explicit destination and required review hash", () =>
  Effect.gen(function* () {
    const path = ["diagnostics", "export"];
    const help = toJsonHelpDoc(yield* captureHelpDoc(path));
    expect(help.usage).toBe("axm diagnostics export [flags] <id> <destination>");
    expect(
      help.args?.map(({ name, required, variadic }) => ({ name, required, variadic })),
    ).toEqual([
      { name: "id", required: true, variadic: undefined },
      { name: "destination", required: true, variadic: undefined },
    ]);
    expect(help.args?.find(({ name }) => name === "destination")?.description).toBe(
      "New local file for the reviewed record; never uploaded",
    );
    expect(help.flags.find(({ name }) => name === "review-sha256")?.required).toBe(true);
  }),
);
