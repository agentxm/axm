import * as Schema from "effect/Schema";

import { PackageUrlSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { AgentExtensionSourceSchema } from "@agentxm/extension-model/unstable/recommendations/agent-extensions";
import { DiscoveryResolvedExtensionSchema } from "@agentxm/registry-client";
import type { DiscoverExtensionsResult } from "@agentxm/workspace-features/discovery";

import { discoverDoc } from "../../root/discover/view.js";
import { galleryModule, galleryWidths } from "./fixture.js";

const companion = (
  owner: string,
  type: "skill" | "subagent",
  name: string,
  version: string,
  trust: {
    readonly attestedBy: ReadonlyArray<"package" | "extension">;
    readonly official: boolean;
  },
) => ({
  ref: `${owner}/${type}s/${name}`,
  source: { type: "registry", url: new URL("https://registry.agentxm.ai") } as const,
  type,
  embedded: false,
  recommended: trust.attestedBy.includes("package"),
  previews: [
    ["axm", type + "s", "install", `agentxm:${owner}/${type}s/${name}@${version}`, "--preview"],
  ],
  conflicts: [],
  declarationIndexes: [],
  resolved: true,
  extension: Schema.decodeUnknownSync(DiscoveryResolvedExtensionSchema)({
    owner,
    type,
    name,
    resolution: { type: "registry", version },
  }),
  packageVersionInRange: true,
  ...trust,
});

const locatorCompanion = (name: string, sourceInput: unknown) => {
  const source = Schema.decodeUnknownSync(AgentExtensionSourceSchema)(sourceInput);
  return {
    ref: `@acme/skills/${name}`,
    source,
    type: "skill",
    embedded: false,
    recommended: true,
    previews: [],
    conflicts: [],
    declarationIndexes: [],
    resolved: true,
    extension: Schema.decodeUnknownSync(DiscoveryResolvedExtensionSchema)({
      owner: "@acme",
      type: "skill",
      name,
      resolution: sourceInput,
    }),
    attestedBy: ["package"],
    official: false,
    packageVersionInRange: true,
  } satisfies DiscoverExtensionsResult["packages"][number]["extensions"][number];
};

const found = {
  document: {
    items: [],
    count: 2,
    candidateCount: 5,
    diagnostics: [],
    coverage: { local: "complete", community: "complete" },
    totalDetected: 14,
    registryAvailable: true,
  },
  registryAvailable: true,
  packages: [
    {
      keys: ["vitest"],
      detectedPackage: Schema.decodeUnknownSync(PackageUrlSchema)("pkg:npm/vitest@3.2.4"),
      extensions: [
        companion("@acme", "skill", "code-review", "1.4.0", {
          attestedBy: ["package", "extension"],
          official: true,
        }),
        companion("@acme", "subagent", "reviewer", "0.9.0", {
          attestedBy: ["package", "extension"],
          official: false,
        }),
        locatorCompanion("git-review", {
          type: "git",
          url: "https://github.com/acme/review-tools.git",
          path: "skills/git-review",
          revision: "v2.1.0",
        }),
      ],
    },
    {
      keys: ["eslint"],
      detectedPackage: Schema.decodeUnknownSync(PackageUrlSchema)("pkg:npm/eslint@9.30.0"),
      extensions: [
        companion("@sam", "skill", "review-notes", "0.2.1", {
          attestedBy: ["extension"],
          official: false,
        }),
        locatorCompanion("local-review", {
          type: "path",
          path: "extensions/local-review",
        }),
      ],
    },
  ],
} satisfies DiscoverExtensionsResult;

const none = {
  document: {
    items: [],
    count: 0,
    candidateCount: 0,
    diagnostics: [],
    coverage: { local: "complete", community: "not-requested" },
    totalDetected: 14,
    registryAvailable: true,
  },
  registryAvailable: true,
  packages: [],
} satisfies DiscoverExtensionsResult;

export default galleryModule(
  { name: "ref-small--discover", doc: discoverDoc(found), snapshotWidths: galleryWidths },
  { name: "ref-small--discover-empty", doc: discoverDoc(none) },
);
