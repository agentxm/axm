import { withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as HashMap from "effect/HashMap";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { AgentExtensionRecommendationSchema } from "@agentxm/extension-model/unstable/recommendations/agent-extensions";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { readLocalRecommendations } from "./read.js";
import type { DetectedPackage, PackageReader } from "./types.js";

const npmType = Schema.decodeUnknownSync(PackageTypeSchema)("npm");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);
const makeDeclaration = Schema.decodeUnknownSync(AgentExtensionRecommendationSchema);

describe("readLocalRecommendations", () => {
  it.effect("keeps recommendations attached to distinct observations of the same identity", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const purl = makePurl({ type: "npm", name: "same", version: "1.0.0" });
        const first: DetectedPackage = { purl, type: npmType, source: "one/package.json" };
        const second: DetectedPackage = { purl, type: npmType, source: "two/package.json" };
        const firstRefs = [makeDeclaration({ ref: "@acme/skills/first" })];
        const secondRefs = [makeDeclaration({ ref: "@acme/skills/second" })];
        const reader: PackageReader = {
          type: npmType,
          read: (pkg) => Effect.succeed(Option.some(pkg === first ? firstRefs : secondRefs)),
        };
        const result = yield* readLocalRecommendations([first, second], [reader]);
        expect(Option.getOrUndefined(HashMap.get(result, first))).toEqual(firstRefs);
        expect(Option.getOrUndefined(HashMap.get(result, second))).toEqual(secondRefs);
      }),
    ),
  );
});
