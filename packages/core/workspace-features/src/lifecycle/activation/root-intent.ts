import * as Result from "effect/Result";
import { formatFqn, parseFqn } from "@agentxm/extension-model/unstable/extensions";
import { installRefused } from "@agentxm/workspace-kernel/operations";

/**
 * Resolve one activation target without opening a workspace. Missing or
 * versioned identities fail with a usage refusal.
 *
 * @example
 * ```ts
 * import { resolveRootActivationIntent } from "@agentxm/workspace-features/lifecycle"
 * const target = resolveRootActivationIntent("@acme/skills/review")
 * ```
 */
export const resolveRootActivationIntent = (input: string) =>
  parseFqn(input.trim()).pipe(
    Result.mapError(() =>
      installRefused({
        category: "usage",
        detail:
          "Root enable and disable require an unversioned extension FQN (@owner/<plural-type>/<name>)",
        suggestions: [
          {
            description:
              "Use an unversioned FQN from axm list, or the matching typed enable/disable command with a local name.",
          },
        ],
      }),
    ),
    Result.map((parsed) => ({ ...parsed, fqn: formatFqn(parsed) })),
  );
