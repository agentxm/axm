import { readFileSync } from "node:fs";

// These are native JS Boundaries descriptors. Extend this enforced scope as
// capabilities acquire their final owners; unconverted packages retain Nx's
// existing constraints until the corresponding capability gate is active.
export const capabilityElements = [
  {
    type: "frontstage",
    pattern: "packages/core/extension-kinds/src/mcp-connections/lifecycle",
    capture: ["strategy"],
    partialMatch: false,
  },
  {
    type: "frontstage",
    pattern: "packages/core/extension-kinds/src/skills/lifecycle",
    capture: ["strategy"],
    partialMatch: false,
  },
  {
    type: "frontstage",
    pattern: "packages/core/extension-kinds/src/subagents/lifecycle",
    capture: ["strategy"],
    partialMatch: false,
  },
  {
    type: "backstage",
    pattern: "packages/*/extension-model/src",
    capture: ["strategy"],
    partialMatch: false,
  },
  {
    type: "backstage",
    pattern: "packages/*/host-primitives/src",
    capture: ["strategy"],
    partialMatch: false,
  },
  {
    type: "backstage",
    pattern: "packages/*/cli-maintenance/src/official-skill",
    capture: ["strategy"],
    partialMatch: false,
  },
  {
    type: "frontstage",
    pattern: "packages/*/cli-maintenance/src/self-update",
    capture: ["strategy"],
    partialMatch: false,
  },
  { type: "test-support", pattern: "tools/specification-metadata/src", partialMatch: false },
  { type: "test-support", pattern: "tools/test-support/src", partialMatch: false },
];

const capabilityRoots = [
  "packages/core/extension-kinds/src/mcp-connections/lifecycle/domain",
  // Enforce the extracted application contracts. The remaining install,
  // projection, and source-acquisition implementations still need migration.
  "packages/core/extension-kinds/src/skills/lifecycle/application",
  "packages/core/extension-kinds/src/subagents/lifecycle/application",
  "packages/core/extension-model/src",
  "packages/generic/host-primitives/src",
  "packages/supporting/cli-maintenance/src/official-skill",
  "packages/supporting/cli-maintenance/src/self-update",
];

const slicePackages = ["workspace-kernel", "extension-kinds", "workspace-features"];

// The cycle gate cruises every slice of the three workspace packages; the
// capability roots inside extension-kinds are already covered by it.
export const cycleRoots = [
  ...slicePackages.map((name) => `packages/core/${name}/src`),
  ...capabilityRoots.filter((root) => !root.startsWith("packages/core/extension-kinds/src/")),
];

// The cruise follows imports into supporting packages that are not gated here
// (their own cycles are out of scope), so file cycles are judged from the roots.
export const cycleRootPath = `^(?:${cycleRoots.join("|")})/`;

// A feature declares its demand. Only workspace composition installs the executor and only
// that executor constructs an observation port. Logical writers can retire through their port.
export const workspaceObservationBoundaries = [
  {
    name: "workspace-composition-owns-observation-execution",
    severity: "error",
    from: { pathNot: "^packages/core/workspace-kernel/src/workspace-state/live\\.ts$" },
    to: { path: "^packages/core/workspace-kernel/src/workspace-state/workspace/read-view\\.ts$" },
  },
  {
    name: "executor-owns-observation-ports",
    severity: "error",
    from: {
      pathNot: "^packages/core/workspace-kernel/src/workspace-state/workspace/read-view\\.ts$",
    },
    to: {
      path: "^packages/core/workspace-kernel/src/workspace-state/workspace/observation-read-view\\.ts$",
    },
  },
  {
    name: "executor-and-document-writers-own-invalidation",
    severity: "error",
    from: {
      pathNot:
        "^packages/core/workspace-kernel/src/workspace-state/workspace/(read-view|documents)\\.ts$",
    },
    to: {
      path: "^packages/core/workspace-kernel/src/workspace-state/workspace/read-phase-lifetime\\.ts$",
    },
  },
];

// Folder cycles count only between slices (one folder under src/). Sub-folders
// inside one slice are organisational (lifecycle/install and lifecycle/uninstall
// may cycle), so the folder rule matches slice folders at both ends.
export const sliceFolder = `^packages/core/(?:${slicePackages.join("|")})/src/[^/]+$`;

export const capabilitySourceFiles = capabilityRoots.map(
  (root) => `${root}/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}`,
);

// Workspace packages resolve to their TypeScript source, so lint needs no build.
export const sourceResolverConditions = ["axm-source", "import", "node", "default"];

// The external libraries domain and application policy may import.
export const policyExternalModules = ["effect", "semver", "packageurl-js", "spdx-expression-parse"];

// Adapters, composition, and tests reach the generic host primitives through
// their public entry point.
export const capabilityAllows = [
  {
    from: { file: { categories: ["adapter", "composition", "test"] } },
    allow: {
      to: {
        element: {
          path: "packages/generic/host-primitives/src",
          fileInternalPath: "index.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
        },
      },
    },
  },
];

const model = JSON.parse(
  readFileSync(
    new URL("../../packages/core/extension-model/package.json", import.meta.url),
    "utf8",
  ),
);
export const capabilityFileDescriptors = [
  {
    pattern: Object.values(model.exports).map(
      (entry) => `packages/core/extension-model/${entry["axm-source"].slice(2)}`,
    ),
    category: "domain-api",
  },
  { pattern: "packages/core/extension-model/src/**/*", category: "domain" },
  {
    pattern: "packages/generic/host-primitives/src/work-observation.ts",
    category: "application-api",
  },
  { pattern: "packages/generic/host-primitives/src/**/*", category: "adapter" },
];
