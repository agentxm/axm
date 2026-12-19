import type { ExtensionListDocument } from "@agentxm/workspace-features/inspection";

import type { Lines } from "../../screen/doc.js";
import { listDoc } from "../../root/list/view.js";
import { galleryModule } from "./fixture.js";

type ListItem = Extract<
  ExtensionListDocument["items"][number],
  { readonly installed: boolean | null }
>;

const item = (
  ref: string,
  type: ListItem["type"],
  facts: Partial<Omit<ListItem, "type">> = {},
): ListItem => {
  const base = {
    fqn: ref,
    scope: "project",
    inspection: { state: "not-requested" },
    agents: { configured: [], observed: [] },
    name: ref.split("/").at(-1) ?? ref,
    management: "direct",
    installed: true,
    enabled: true,
    version: "1.0.0",
    source: {
      kind: "registry",
      locator: `agentxm:${ref}@^${facts.version ?? "1.0.0"}`,
      identity: ref,
    },
    assessment: { state: "not-checked" },
    ...facts,
  } as const;
  return type === "mcp-server"
    ? { ...base, type, localName: base.name, resolution: null }
    : { ...base, type };
};

/**
 * An inventory that points at the row needing attention (*Interaction
 * patterns*, board `A · Read`, frame *Inventory table*).
 *
 * Groups share columns. A leftover carries a warning, a disabled connection
 * retains its management, and a pack member is distinguished from both.
 */
const aReadInventoryTable: Lines = listDoc({
  filter: "all",
  items: [
    item("@acme/skills/code-review", "skill", { version: "1.4.0" }),
    item("@acme/skills/triage", "skill", {
      version: "2.0.1",
      management: "pack",
      packOrigins: ["@acme/packs/review-kit"],
    }),
    item("@acme/subagents/reviewer", "subagent", { version: "0.9.0" }),
    item("@acme/packs/review-kit", "pack", {
      version: "2.1.0",
      enabled: null,
      activeMemberCount: 1,
    }),
    item("github", "mcp-server", { enabled: false, source: { kind: "path", locator: "./github" } }),
    item("@legacy/skills/changelog", "skill", {
      version: "0.3.0",
      management: "leftover",
      enabled: null,
    }),
  ],
});

/** Seven types share a table. Several rows repeat the same pack owner. */
const reviewKit = "@acme/packs/review-kit";
const member = { management: "pack", packOrigins: [reviewKit] } as const;
const families = listDoc({
  filter: "all",
  items: [
    item("@acme/knowledge/team-guide", "knowledge", { version: "2.3.0" }),
    item(reviewKit, "pack", { version: "2.1.0", activeMemberCount: 6 }),
    item("@acme/rules/public-apis", "rule", member),
    item("@acme/skills/code-review", "skill", { ...member, version: "1.4.0" }),
    item("@acme/skills/review-tests", "skill", member),
    item("@acme/skills/triage", "skill", { ...member, version: "2.0.1" }),
    item("@acme/skills/release-notes", "skill"),
    item("@acme/subagents/reviewer", "subagent", { ...member, version: "0.9.0" }),
    item("@acme/hooks/check-diff", "hook", member),
    item("github", "mcp-server", { source: { kind: "path", locator: "./github" } }),
  ].map((entry) => ({
    ...entry,
    agents: { configured: ["claude-code", "codex"], observed: [] },
  })),
});

export default galleryModule(
  { name: "a-read--inventory-table", doc: aReadInventoryTable },
  { name: "a-read--extension-families", doc: families },
);
