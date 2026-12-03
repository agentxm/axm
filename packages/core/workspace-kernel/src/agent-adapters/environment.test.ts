import * as NodeServices from "@effect/platform-node/NodeServices";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import { AgentExecutableResolver, AgentExecutableResolverLive } from "./detection.js";

describe("agent environment configuration", () => {
  it.effect("finds an executable in a later PATH directory", () =>
    Effect.gen(function* () {
      const resolver = yield* AgentExecutableResolver;
      expect(yield* resolver.exists("agent-cli.exe")).toBe(true);
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          AgentExecutableResolverLive.pipe(
            Layer.provide(
              Layer.mergeAll(
                NodeServices.layer,
                FileSystem.layerNoop({
                  exists: (target) =>
                    Effect.succeed(target === path.join("second", "agent-cli.exe")),
                }),
              ),
            ),
          ),
          ConfigProvider.layer(
            ConfigProvider.fromEnv({
              env: {
                PATH: ["first", "second", "third"].join(path.delimiter),
                PATHEXT: ".EXE",
              },
            }),
          ),
        ),
      ),
    ),
  );
});
