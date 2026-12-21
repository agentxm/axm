import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import { parseExtensionFqnParts } from "@agentxm/extension-model/unstable/extensions";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";

import { ViewExtension } from "./view-extension.js";
import {
  inspectionRegistryUrl,
  makeRecordedRegistryPort,
  publishedSkillSelection,
} from "../testing.js";

describe("Extension archival details", () => {
  it.effect("reports archival alongside deprecation with archival precedence", () => {
    const handle = "@acme/skills/review";
    const parts = parseExtensionFqnParts(handle);
    if (parts === undefined) throw new Error("Expected a fully qualified handle");
    const registry = makeRecordedRegistryPort((request) => ({
      body: publishedSkillSelection(request, {
        archival: {
          archivedAt: "2026-09-19T00:00:00.000Z",
          message: "No longer maintained",
        },
        deprecation: {
          deprecatedAt: "2026-09-18T00:00:00.000Z",
          reason: "other",
          message: "Move to the replacement.",
        },
        versions: [
          {
            version: "1.0.0",
            published: "2026-01-01T00:00:00.000Z",
          },
        ],
      }),
    }));

    return Effect.gen(function* () {
      const endpoint = decodeRegistryEndpointSync(inspectionRegistryUrl);
      const targetRegistry = { registryName: "agentxm", endpoint, defaultEndpoint: endpoint };
      const result = yield* ViewExtension.read({
        handle,
        parts,
        targetRegistry,
        field: Option.none(),
      });

      expect(result.document.lifecycleState).toBe("archived");
      const archival = result.document.archival;
      if (archival === null) throw new Error("Expected archival state");
      expect(archival.message).toBe("No longer maintained");
      expect(DateTime.formatIso(archival.archivedAt)).toBe("2026-09-19T00:00:00.000Z");
      expect(result.document.deprecation?.message).toBe("Move to the replacement.");
    }).pipe(Effect.provide(Layer.provideMerge(registry.layer, NodeServices.layer)));
  });
});
