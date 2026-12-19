import { galleryModule } from "../test-support/gallery/fixture.js";
import { inventoryDiagnosticsDoc, type InventoryItem } from "./inventory-view.js";
import { listDoc } from "./list/view.js";

type HookFacts = Partial<Omit<Exclude<InventoryItem, { type: "mcp-server" }>, "type">>;
const hook = (name: string, facts: HookFacts): InventoryItem => ({
  name,
  type: "hook",
  scope: "project",
  fqn: `@acme/hooks/${name}`,
  management: "direct",
  source: {
    kind: "registry",
    locator: `company:@acme/hooks/${name}`,
    identity: `@acme/hooks/${name}`,
  },
  agents: { configured: ["claude-code"], observed: [] },
  inspection: { state: "not-requested" },
  installed: true,
  enabled: true,
  version: "1.0.0",
  locked: true,
  ...facts,
});

const hooks = [
  hook("format-on-save", {}),
  hook("block-secrets", { management: "pack", packOrigins: ["@acme/packs/review-kit"] }),
  hook("legacy-notify", {
    management: "unmanaged",
    enabled: false,
    source: { kind: "unmanaged" },
    locked: false,
  }),
];

/** A typed inventory retains pack names, lock state, and evidence of an incomplete read. */
export default galleryModule({
  name: "a-read--type-inventory",
  doc: listDoc({
    items: hooks,
    types: ["hook"],
    filter: "all",
    conditions: inventoryDiagnosticsDoc(
      {
        observationDiagnostics: [
          { code: "unreadable", path: ".codex/hooks.json", message: "The file is not valid JSON" },
        ],
        items: hooks,
      },
      "hook",
    ),
  }),
});
