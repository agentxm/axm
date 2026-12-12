/**
 * The coding-agent repository service.
 *
 * The per-agent adapter contract (`CodingAgent`) is native format mechanics
 * and lives in `@agentxm/workspace-kernel/agent-adapters`; deciding which agents a
 * workspace projects onto is a core decision, so the repository that answers
 * it lives here.
 *
 * The settings-derived members keep `SettingsReader` in `R`. The decisions
 * themselves are pure over the configured agent IDs (`selection.ts`), so a
 * caller that already holds those IDs never needs the service at all.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect";
import * as ServiceMap from "effect/Context";
import type { CodingAgent } from "../../agent-adapters/index.js";
import type { ConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import type { SettingsReader, WorkspaceSettingsReadFailure } from "../../workspace-state/index.js";

/** Repository for coding-agent implementations. */
export interface CodingAgentRepositoryService {
  readonly get: (id: ConfigurableAgentId) => Effect.Effect<CodingAgent>;
  readonly all: Effect.Effect<ReadonlyArray<CodingAgent>>;
  readonly getConfiguredAgents: () => Effect.Effect<
    ReadonlyArray<CodingAgent>,
    WorkspaceSettingsReadFailure,
    SettingsReader
  >;
  readonly getMaterializationAgents: () => Effect.Effect<
    ReadonlyArray<CodingAgent>,
    WorkspaceSettingsReadFailure,
    SettingsReader
  >;
  readonly getUnknownConfiguredAgentIds: () => Effect.Effect<
    ReadonlyArray<string>,
    WorkspaceSettingsReadFailure,
    SettingsReader
  >;
}

export class CodingAgentRepository extends ServiceMap.Service<
  CodingAgentRepository,
  CodingAgentRepositoryService
>()("@agentxm/workspace-kernel/projection/agents/coding-agent-repository/CodingAgentRepository") {
  /**
   * Read every registered agent without consulting workspace settings.
   *
   * @example
   * ```ts
   * import { CodingAgentRepository } from "@agentxm/workspace-kernel/projection"
   * const agents = CodingAgentRepository.all
   * ```
   */
  static readonly all: Effect.Effect<ReadonlyArray<CodingAgent>, never, CodingAgentRepository> =
    CodingAgentRepository.use((repository) => repository.all);
}
