import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { describe, expect, it } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import { RegistryTransportTest } from "@agentxm/registry-client/testing";

import { sourceResolutionFailureCategory } from "./errors.js";
import { resolveIdentifier } from "./resolve-identifier.js";
import {
  desiredNode,
  makeTestWorkspaceCatalog,
  type TestWorkspaceCatalogOptions,
} from "./test-helpers.js";

const resolveInstalled = (
  input: string,
  nodes: NonNullable<TestWorkspaceCatalogOptions["desiredExtensionGraph"]>,
) =>
  resolveIdentifier({
    input,
    resourceType: "skill",
    scope: "installed",
    registrySourceName: "agentxm",
  }).pipe(
    Effect.provide(
      Layer.mergeAll(
        makeTestWorkspaceCatalog({
          desiredExtensionGraph: nodes,
          registrySources: [
            {
              name: "agentxm",
              type: "registry",
              location: decodeRegistryEndpointSync("file:///tmp/registry"),
            },
          ],
        }),
        Layer.provideMerge(RegistryTransportTest(FetchHttpClient.layer), NodeServices.layer),
      ),
    ),
  );

describe("resolveIdentifier", () => {
  it.effect("resolves a unique installed bare name", () =>
    Effect.gen(function* () {
      const resolved = yield* resolveInstalled("code-review", {
        problems: [],
        packMembership: [],
        nodes: [desiredNode("skill", "localKey", "agentxm:@acme/skills/code-review")],
      });

      expect(resolved.fqn).toBe("@acme/skills/code-review");
      expect(Option.getOrUndefined(resolved.installedName)).toBe("localKey");
    }),
  );

  it.effect("fails on ambiguous installed bare names", () =>
    Effect.gen(function* () {
      const result = yield* Effect.result(
        resolveInstalled("code-review", {
          problems: [],
          packMembership: [],
          nodes: [
            desiredNode("skill", "acmeReview", "@acme/skills/code-review"),
            desiredNode("skill", "otherReview", "@other/skills/code-review"),
          ],
        }),
      );

      expect(result._tag).toBe("Failure");
      if (result._tag === "Failure") {
        expect(sourceResolutionFailureCategory(result.failure)).toBe("internal");
      }
    }),
  );
});
