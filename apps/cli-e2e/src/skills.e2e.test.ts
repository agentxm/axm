import "./cli-commands/skills/list/command.e2e.js";
import "./cli-commands/skills/publish/publish.e2e.js";
import "./cli-commands/skills/uninstall/command.e2e.js";
import "./cli-commands/skills/update/command.e2e.js";

/**
 * Binds this file's evidence to the requirement identities it executes at the
 * process boundary. The literal shape is read by the specification catalog;
 * cli-e2e deliberately has no code dependency on the specifications package.
 */
export const executionBinding = {
  requirements: [
    "cli/update/advances-resolution-within-intent",
    "cli/publish/requires-explicit-acceptance-for-non-head-source",
    "cli/inventories-can-run-before-setup",
    "cli/type-lists-report-local-state",
    "cli/invalid-workspace-state-gates-operations",
  ],
  boundary: "process",
  rationale:
    "Runs real skills update and publish commands, proving local-source advancement plus Git HEAD source review, explicit warning acceptance, process exit codes, machine output, and Registry effects; its imported cli-commands/skills/list/command.e2e.ts scenarios additionally observe inventory before setup, user-scope discovery, and a malformed lockfile, and the imported uninstall scenario observes an install/uninstall journey. Execution is attributed to this Vitest entrypoint, with imported source bytes included in the repository execution inputs.",
} as const;
