import * as os from "node:os";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { configuredUserHome, resolveUserHome } from "./user-home.js";

describe("user home", () => {
  it.effect("treats an empty override as absent", () =>
    Effect.gen(function* () {
      expect(yield* configuredUserHome).toEqual(Option.none());
      expect(yield* resolveUserHome()).toBe(os.homedir());
    }).pipe(
      Effect.provide(
        ConfigProvider.layer(
          ConfigProvider.fromEnv({ env: { AXM_USER_HOME: "" }, preserveEmptyStrings: true }),
        ),
      ),
    ),
  );
});
