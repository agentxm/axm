import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { selectCompileTargets } from "./compile.js";

it.effect("selects one release asset without cleaning sibling target outputs", () =>
  Effect.gen(function* () {
    const request = yield* selectCompileTargets(["--target=bun-linux-arm64"], "darwin", "arm64");
    expect(request.targets.map(({ output }) => output)).toEqual(["axm-linux-arm64"]);
    expect(request.output).toBe("bin");
    expect(request.cleanDirectory).toBe(false);
  }),
);
