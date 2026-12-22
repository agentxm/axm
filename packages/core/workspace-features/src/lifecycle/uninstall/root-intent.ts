import {
  publicRecoveryValue,
  recoveryPositional,
  installRefused,
  type OperationRefused,
} from "@agentxm/workspace-kernel/operations";
import * as Result from "effect/Result";
import * as Option from "effect/Option";

import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
import {
  splitExtensionReference,
  type ExtensionName,
  type Handle,
} from "@agentxm/extension-model/unstable/extensions";
import { parseInputPattern } from "@agentxm/extension-model/unstable/sources/parser";

import { decodeRootRegistryFqn } from "../root-registry-fqn.js";

export interface RootUninstallIntent {
  readonly source: string;
  readonly owner: Handle;
  readonly type: InstallableExtensionType;
  readonly name: ExtensionName;
}

const rootUninstallFqnGrammar = "@<handle>/<plural-type>/<name>";

const genericPerTypeUninstallGuidance =
  "Use the matching per-type uninstall command instead: `axm skills uninstall <name>`, `axm subagents uninstall <name>`, `axm packs uninstall <name>`, or `axm mcps uninstall <name>`.";

const rootUninstallRegistryOnlyHowToFix = (source: string): string => {
  const parsed = parseInputPattern(source);

  if (Option.isNone(parsed)) {
    return `Use \`axm uninstall ${rootUninstallFqnGrammar}\`. ${genericPerTypeUninstallGuidance}`;
  }

  switch (parsed.value.pattern.pattern) {
    case "name-input":
    case "glob-input":
      return `Root uninstall only accepts registry FQNs. Use the matching per-type command instead: \`axm skills uninstall ${source}\`, \`axm subagents uninstall ${source}\`, \`axm packs uninstall ${source}\`, or \`axm mcps uninstall ${source}\`.`;
    case "package-input":
    case "file-path-pattern":
    case "url-input":
    case "git-scp-address":
    case "shorthand-input":
    case "slash-pattern":
    case "registry-pattern-input":
      return `Use \`axm uninstall ${rootUninstallFqnGrammar}\`. ${genericPerTypeUninstallGuidance}`;
    case "workspace-pattern-input":
      return "Use the matching per-type uninstall command for a workspace-authored extension.";
  }
};

/**
 * Root uninstall accepts only a registry FQN: it is the one form that names
 * the extension type without guessing, and every other spelling has a
 * per-type command that already knows the type. Malformed, unsupported
 * or versioned identities carry an operation refusal with recovery guidance.
 *
 * @example
 * ```ts
 * import { resolveRootUninstallIntent } from "@agentxm/workspace-features/lifecycle"
 * const target = resolveRootUninstallIntent("@acme/skills/review")
 * ```
 */
export const resolveRootUninstallIntent = (
  input: string,
): Result.Result<RootUninstallIntent, OperationRefused> => {
  const source = input.trim();

  if (!source.startsWith("@")) {
    return Result.fail(
      installRefused({
        category: "usage",
        detail: "Root uninstall only accepts registry FQNs",
        suggestions: [{ description: rootUninstallRegistryOnlyHowToFix(source) }],
      }),
    );
  }

  const reference = splitExtensionReference(source);
  const decoded = decodeRootRegistryFqn({
    verb: "uninstall",
    grammar: rootUninstallFqnGrammar,
    source,
    fqn: reference.name,
  });
  if (Result.isFailure(decoded)) return Result.fail(decoded.failure);
  const { ref, type } = decoded.success;

  if (reference.constraint !== undefined) {
    return Result.fail(
      installRefused({
        category: "usage",
        detail: "Uninstall requires an unversioned extension FQN",
        recover: `Use ${rootUninstallFqnGrammar}; uninstall removes the configured extension`,
        suggestions: [
          {
            description: "Remove the configured extension",
            invocation: {
              command: ["uninstall"],
              arguments: [recoveryPositional(publicRecoveryValue(reference.name))],
            },
          },
        ],
      }),
    );
  }

  return Result.succeed({
    source,
    owner: ref.owner,
    type,
    name: ref.name,
  });
};
