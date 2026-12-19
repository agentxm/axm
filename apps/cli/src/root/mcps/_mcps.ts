import { makeLocalCheckCommand } from "../check/command.js";
import { Command } from "effect/cli";

import { LearnMore, formatLearnMore } from "../../formatter.js";
import { groupCapabilities, withCommandCapabilities } from "../shared/command-capabilities.js";
import { makeExtensionShowCommand } from "../shared/extension-show.js";
import { adoptCommand } from "./adopt.js";
import { addCommand } from "./add.js";
import { makeActivationCommands } from "../activation-handler.js";
import { importCommand } from "./import.js";
import { mcpsInstallCommand as installCommand } from "../install/command.js";
import { listCommand } from "./list.js";
import { newCommand } from "./new.js";
import { mcpsPublishCommand as publishCommand } from "../publish/per-type-command.js";
import { makePerTypeUninstallCommand } from "../shared/uninstall-command.js";
import { makePerTypeUpdateCommand } from "../update/per-type-command.js";

const updateCommand = makePerTypeUpdateCommand("mcp-server");

const uninstallCommand = makePerTypeUninstallCommand("mcp-server");

const { enableCommand, disableCommand } = makeActivationCommands("mcp-server");

const showCommand = makeExtensionShowCommand("mcp-server");

export const mcpsCommand = Command.make("mcps").pipe(
  Command.withDescription("Manage MCP connections and extensions"),
  withCommandCapabilities(groupCapabilities),
  Command.annotate(
    LearnMore,
    formatLearnMore([
      ["axm help mcps", "Configure MCP connections and manage extensions"],
      ["axm help mcp-schema", "Print the MCP extension manifest JSON Schema"],
    ]),
  ),
  Command.withExamples([
    {
      command: "axm mcps install @acme/mcps/my-server",
      description: "Install an MCP extension from the registry",
    },
    {
      command: "axm mcps uninstall my-server",
      description: "Remove an MCP connection",
    },
  ]),
  Command.withSubcommands([
    {
      group: "MANAGE CONNECTIONS",
      commands: [
        installCommand,
        updateCommand,
        uninstallCommand,
        listCommand,
        showCommand,
        makeLocalCheckCommand("mcp-server"),
        enableCommand,
        disableCommand,
        addCommand,
        adoptCommand,
      ],
    },
    {
      group: "AUTHOR EXTENSIONS",
      commands: [newCommand, importCommand, publishCommand],
    },
  ]),
);
