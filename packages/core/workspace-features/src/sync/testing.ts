/**
 * @agentxm/workspace-features/sync deterministic test helpers.
 *
 * A reconciliation runs over a real workspace and the real per-type managers,
 * so this module does not answer for those. What it supplies is the request a
 * sweep is admitted with. Production source never imports this module.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as Option from "effect/Option";

import type { SyncWorkspaceRequest } from "./sync-workspace.js";

/**
 * A whole-workspace sweep: no single target and no type filter. Override
 * `target` or `types` for the narrowed forms `axm sync` admits.
 */
export const syncRequest = (
  overrides: Partial<SyncWorkspaceRequest> = {},
): SyncWorkspaceRequest => ({
  target: Option.none(),
  types: [],
  ...overrides,
});
