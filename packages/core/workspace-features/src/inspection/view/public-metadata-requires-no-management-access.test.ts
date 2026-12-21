import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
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

const publishedIndex = {
  owner: "@acme",
  type: "skill",
  name: "review",
  description: "Review guidance",
  publisherBindingId: "hbnd_read_fixture",
  visibility: "public",
  archival: null,
  deprecation: null,
  versions: [
    { version: "1.1.0", published: "2026-02-01T00:00:00.000Z", integrity: "sha512-BBBB==" },
    { version: "1.0.0", published: "2026-01-01T00:00:00.000Z", integrity: "sha512-AAAA==" },
  ],
};

describe("Anonymous public view", () => {
  it.effect("reads a public index without a workspace service", () => {
    const registry = makeRecordedRegistryPort((request) => ({
      body: publishedSkillSelection(request, publishedIndex),
    }));
    const handle = "@acme/skills/review";
    const parts = parseExtensionFqnParts(handle);
    if (parts === undefined) throw new Error("Expected a fully qualified handle");
    return Effect.gen(function* () {
      // No workspace layer is provided: the pre-setup path is a request input.
      const endpoint = decodeRegistryEndpointSync(inspectionRegistryUrl);
      const targetRegistry = { registryName: "agentxm", endpoint, defaultEndpoint: endpoint };
      const result = yield* ViewExtension.read({
        handle,
        parts,
        targetRegistry,
        field: Option.none(),
      });
      expect(result.outcome).toBe("document");
      expect(result.document).toMatchObject({ fqn: handle, visibility: "public" });
      expect(registry.requests).toHaveLength(1);
      expect(registry.requests[0]).toMatchObject({
        method: "POST",
        url: `${inspectionRegistryUrl}/v1/resolutions`,
        hasAuthorization: false,
      });
    }).pipe(Effect.provide(Layer.provideMerge(registry.layer, NodeServices.layer)));
  });
});
