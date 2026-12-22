/**
 * CLI command definition for `axm discover`.
 */

import { Command, Flag, Param } from "effect/cli";
import { withArgvTracking } from "../../cli-runtime/index.js";
import { withRuntime } from "../../runtime.js";
import { readOnlyCapabilities, withCommandCapabilities } from "../shared/command-capabilities.js";

import { handleDiscover } from "./handler.js";

const discoverConfig = {
  community: Flag.String("community").pipe(
    Param.withDescription(
      "Send real name and version to the AgentXM Registry. Repeat per key. Qualify as npm:key.",
    ),
    Flag.atLeast(0),
  ),
};

export const discoverCommand = Command.make("discover", discoverConfig, ({ community }) =>
  handleDiscover(community).pipe(withRuntime()),
).pipe(
  withArgvTracking(discoverConfig),
  withCommandCapabilities(readOnlyCapabilities()),
  Command.withDescription(
    "Find embedded Skills and recommendations without installing them. Community lookup may record the software identity.",
  ),
  Command.withExamples([
    {
      command: "axm discover",
      description: "Inspect direct dependencies for embedded Skills and publisher recommendations",
    },
    {
      command: "axm discover --community widget-kit",
      description: "Check published extensions for this installed dependency",
    },
    {
      command: "axm skills install package:npm/widget-kit//skills/review --preview",
      description: "Review one embedded Skill. Omit --preview to accept its contents.",
    },
    {
      command: "axm -C ./my-project discover",
      description: "Discover extensions for a specific directory",
    },
    {
      command: "axm discover --json",
      description: "Print discovery results as JSON",
    },
  ]),
);
