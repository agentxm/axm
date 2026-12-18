import type { Command } from "effect/cli";
import {
  groupCapabilities,
  registeredCommandCapabilities,
} from "./root/shared/command-capabilities.js";

/** Index the registered command vocabulary once for dispatch and trace admission. */
export const indexCommandRoutes = (root: Command.Command.Any) => {
  const routes = new Map(
    registeredCommandCapabilities(root).map(({ path, capabilities }) => [
      path.join(" ") || "root",
      capabilities,
    ]),
  );
  return {
    routes: [...routes.keys(), "unresolved"],
    // The route probe precedes argument validation. Only an unconditional
    // query is known yet. Accepted handlers publish their parsed mode.
    resolve: (path: ReadonlyArray<string>) => {
      const candidate = path.join(" ") || "root";
      const capabilities = routes.get(candidate);
      return {
        help: capabilities === groupCapabilities || candidate === "help",
        trace: {
          "axm.command.route": routes.has(candidate) ? candidate : "unresolved",
          "axm.operation.mode": capabilities?.effect === "none" ? "query" : "unresolved",
        },
      } as const;
    },
  };
};
