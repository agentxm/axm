/**
 * Which coding-agent identifiers a membership or capability request may name.
 *
 * The configurable catalog is the whole answer: a hosted agent is
 * installed through its vendor rather than through workspace configuration,
 * and anything else is refused before a change is planned, naming the nearest
 * supported id when one is close enough to be a typo.
 *
 * @experimental This API is unstable and may change without notice.
 */

import {
  publicRecoveryValue,
  recoveryPositional,
  recoverySwitch,
  type OperationRefused,
} from "@agentxm/workspace-kernel/operations";

import * as Result from "effect/Result";
import { HOSTED_AGENTS_BY_ID } from "@agentxm/extension-model/unstable/agent-capabilities";
import {
  type ConfigurableAgentId,
  isConfigurableAgentId,
  CONFIGURABLE_AGENT_IDS,
} from "@agentxm/extension-model/unstable/agent-capabilities/identity";

import { configurationRefused } from "../errors.js";
import { isCatalogAgentId } from "./agent-lifecycle.js";

const numberAt = (values: ReadonlyArray<number>, index: number): number => values[index] ?? 0;

const editDistance = (left: string, right: string): number => {
  const previous = Array.from({ length: right.length + 1 }, (_value, index) => index);

  for (let leftIndex = 0; leftIndex < left.length; leftIndex += 1) {
    const current = [leftIndex + 1];
    for (let rightIndex = 0; rightIndex < right.length; rightIndex += 1) {
      const substitutionCost = left[leftIndex] === right[rightIndex] ? 0 : 1;
      current[rightIndex + 1] = Math.min(
        numberAt(current, rightIndex) + 1,
        numberAt(previous, rightIndex + 1) + 1,
        numberAt(previous, rightIndex) + substitutionCost,
      );
    }
    previous.splice(0, previous.length, ...current);
  }

  return previous[right.length] ?? left.length;
};

const nearestAgentId = (input: string): string | undefined => {
  let best: { readonly id: string; readonly distance: number } | undefined;

  for (const id of CONFIGURABLE_AGENT_IDS) {
    const distance = editDistance(input, id);
    if (best === undefined || distance < best.distance) {
      best = { id, distance };
    }
  }

  if (best === undefined) return undefined;
  return best.distance <= Math.max(3, Math.floor(input.length / 2)) ? best.id : undefined;
};

/**
 * Narrow a requested ID to the locally configurable catalog. Hosted agents
 * get vendor instructions and unknown IDs get a correction or a list command.
 *
 * @example
 * ```ts
 * import { validateAgentId } from "@agentxm/workspace-features/configuration"
 * const selected = validateAgentId("claude-code")
 * ```
 */
export const validateAgentId = (
  id: string,
): Result.Result<ConfigurableAgentId, OperationRefused> => {
  if (isCatalogAgentId(id)) {
    if (isConfigurableAgentId(id)) return Result.succeed(id);
    const agent = HOSTED_AGENTS_BY_ID[id];
    return Result.fail(
      configurationRefused({
        category: "validation",
        detail: `${agent.name} is a hosted agent and cannot be added to local workspace configuration. ${agent.installTarget.instructions}`,
        suggestions: [
          {
            description: `Open the ${agent.name} skill installation guide.`,
            url: agent.installTarget.docs,
          },
        ],
      }),
    );
  }

  const nearest = nearestAgentId(id);
  return Result.fail(
    configurationRefused({
      category: "validation",
      detail: `Unknown agent ID: ${id}`,
      suggestions: [
        nearest === undefined
          ? {
              description: "Inspect supported agent IDs.",
              invocation: {
                command: ["agents", "list"],
                arguments: [recoverySwitch("--available", true)],
              },
            }
          : {
              description: `Did you mean "${nearest}"?`,
              invocation: {
                command: ["agents", "add"],
                arguments: [recoveryPositional(publicRecoveryValue(nearest))],
              },
            },
      ],
    }),
  );
};

/** Keep the original order and stop at the first invalid ID. */
export const validateAgentIds = (
  ids: ReadonlyArray<string>,
): Result.Result<ReadonlyArray<ConfigurableAgentId>, OperationRefused> => {
  const agents = new Set<ConfigurableAgentId>();
  for (const id of ids) {
    const decoded = validateAgentId(id);
    if (Result.isFailure(decoded)) return Result.fail(decoded.failure);
    agents.add(decoded.success);
  }
  return Result.succeed([...agents]);
};
