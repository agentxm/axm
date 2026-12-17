import * as Option from "effect/Option";
import {
  publicRecoveryValue,
  recoveryPositional,
  recoverySwitch,
  type CommandInvocation,
} from "@agentxm/workspace-kernel/operations";

import {
  makePerTypeNewCommand,
  runCreateExtensionCommand,
  type NewExtensionArgs,
} from "../shared/create-extension-command.js";

const handleMcpServersNew = (args: NewExtensionArgs) =>
  runCreateExtensionCommand({
    preview: args.preview,
    request: {
      type: "mcp-server",
      name: args.name,
      owner: args.owner,
      description: Option.filter(args.description, (description) => description.length > 0),
    },
    suggestions: (candidate) => [
      {
        description: `The connection starts disabled. Set the server identity and add a package or remote to ${candidate.entryPath}.`,
      },
      {
        description: `Select it in ${candidate.settingsPath} under mcpServers.${candidate.name}.distribution, then review activation.`,
        invocation: {
          command: ["mcps", "enable"],
          arguments: [
            recoveryPositional(publicRecoveryValue(candidate.name)),
            recoverySwitch("--preview", true),
          ],
        } satisfies CommandInvocation,
      },
    ],
  });

export const newCommand = makePerTypeNewCommand("mcp-server", {
  description: "Create a disabled project-workspace MCP package without a distribution",
  extraConfig: {},
  examples: [
    {
      command: "axm mcps new context --preview",
      description: "Preview the files that would be created",
    },
  ],
  handle: handleMcpServersNew,
});
