/** Route a skill or subagent locator to its source. */

import {
  publicRecoveryValue,
  recoveryPositional,
  installRefused,
} from "@agentxm/workspace-kernel/operations";

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { extensionTypeToPlural } from "@agentxm/extension-model/unstable/extensions";
import type { InputParseResult } from "@agentxm/extension-model/unstable/sources/parser";
import { resolveExternalLocator } from "@agentxm/workspace-kernel/sources";

import {
  resolveConfiguredRegistrySource,
  resolveDefaultRegistrySourceByName,
  type InstallableRegistryType,
  type RegistryResolutionOptions,
} from "./registry-source-resolution.js";

export type LocatorInstallType = InstallableRegistryType;

const SCP_ADDRESS_ROUTED: Record<LocatorInstallType, boolean> = {
  skill: true,
  subagent: false,
};

export const resolveInstallSource = Effect.fnUntraced(function* (
  type: LocatorInstallType,
  parseResult: InputParseResult,
  options?: RegistryResolutionOptions,
) {
  const pattern = parseResult.pattern;
  const resolutionOptions = Option.fromUndefinedOr(options);
  switch (pattern.pattern) {
    case "registry-pattern-input":
      if (Option.isSome(pattern.type) && pattern.type.value !== extensionTypeToPlural[type]) {
        return yield* installRefused({
          category: "usage",
          detail: `Cannot install "${pattern.type.value}" extensions with "${extensionTypeToPlural[type]} install"`,
          recover: `Use the "${pattern.type.value}" command instead, or remove the type qualifier to install as a ${type}`,
        });
      }
      return yield* resolveConfiguredRegistrySource({
        sourceName: pattern.sourceName,
        owner: pattern.owner,
        extensionType: type,
        extensionName: pattern.name,
        options: resolutionOptions,
      });
    case "shorthand-input":
    case "slash-pattern":
    case "url-input":
    case "package-input":
    case "file-path-pattern":
      return yield* resolveExternalLocator(pattern);
    case "name-input":
      return yield* resolveDefaultRegistrySourceByName({
        name: pattern.name,
        extensionType: type,
        options: resolutionOptions,
      });
    case "git-scp-address":
      if (SCP_ADDRESS_ROUTED[type]) {
        return yield* resolveExternalLocator(pattern);
      }
      return yield* installRefused({
        category: "usage",
        detail: `Input pattern "${pattern.pattern}" is not supported for ${type} installation`,
        recover: `Use a registry reference (e.g., @owner/${extensionTypeToPlural[type]}/name), a URL, or a shorthand (owner/repo) instead`,
      });
    case "workspace-pattern-input":
      return yield* installRefused({
        category: "conflict",
        detail: `Workspace source "${parseResult.originalInput}" is locally authoritative and cannot be installed over`,
        suggestions: [
          {
            description: "Sync the workspace extension",
            invocation: { command: ["sync"], arguments: [] },
          },
          {
            description: `Enable the workspace ${type}`,
            invocation: {
              command: [extensionTypeToPlural[type], "enable"],
              arguments: [recoveryPositional(publicRecoveryValue("<name>"))],
            },
          },
        ],
      });
    case "glob-input":
      return yield* installRefused({
        category: "usage",
        detail: `Input pattern "${pattern.pattern}" is not supported for ${type} installation`,
        recover: `Use a registry reference (e.g., @owner/${extensionTypeToPlural[type]}/name), a URL, or a shorthand (owner/repo) instead`,
      });
  }
});
