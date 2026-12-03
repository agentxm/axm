import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { LOCKFILE_VERSION } from "../desired/lockfile/schema.js";
import { makeWorkspaceLocation } from "./location.js";

describe("workspace location construction", () => {
  it.effect("refuses a newer lockfile when first use supplies settings", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const temp = yield* fs.realPath(
        yield* fs.makeTempDirectoryScoped({ prefix: "axm-location-" }),
      );
      const projectRoot = path.join(temp, "project");
      const home = path.join(temp, "home");
      yield* fs.makeDirectory(projectRoot, { recursive: true });
      yield* fs.writeFileString(
        path.join(projectRoot, "axm.lock"),
        `version = ${LOCKFILE_VERSION + 1}\n`,
      );

      const failure = yield* makeWorkspaceLocation({
        initialSettings: { agents: ["claude-code"] },
        scope: "project",
        projectRoot: decodeAbsolutePathSync(projectRoot),
      }).pipe(
        Effect.provide(
          ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: home } })),
        ),
        Effect.flip,
      );

      expect(failure).toMatchObject({ _tag: "LockfileVersionUnsupported" });
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
