import * as Effect from "effect/Effect";

import {
  DiscoverExtensions,
  DiscoverOutputSchema,
  type DependencyDiscoveryFailed,
} from "@agentxm/workspace-features/discovery";
import { observeUnit } from "@agentxm/workspace-kernel/operations";

import { emitResult } from "../../screen/index.js";
import { selectedDirectory } from "../shared/scoped-command.js";
import { discoverDoc } from "./view.js";
import { withLiveOperation } from "../../operation-lifecycle.js";
import { ExecutionDirectory } from "../../execution-directory.js";
import { makeAppError } from "../../app-error/index.js";

export const handleDiscover = Effect.fn("Discover.handle")(function* (
  community: readonly string[],
) {
  const executionDirectory = yield* ExecutionDirectory;
  const projectDir = executionDirectory.path;
  const directory = yield* selectedDirectory;
  const result = yield* withLiveOperation(
    { name: "Discover companion extensions", mode: "query" },
    observeUnit(
      { id: "dependencies", label: "project dependencies" },
      DiscoverExtensions.query({ projectDir, community, directory }).pipe(
        Effect.catchTag("DependencyDiscoveryFailed", (failure: DependencyDiscoveryFailed) =>
          Effect.fail(
            makeAppError({ code: failure.category, detail: failure.detail, cause: failure.cause }),
          ),
        ),
      ),
    ),
  );

  yield* emitResult(result.document, DiscoverOutputSchema, () => discoverDoc(result));
});
