import * as textFormat from "../../screen/paint-text.js";
import type { ShareWorkspaceDocument } from "@agentxm/workspace-features/sharing";
import { count, recordDoc, type Lines } from "../../screen/index.js";

/**
 * What sharing the workspace's authored extensions gives another project:
 * where they come from and whether that origin is reachable, the package
 * metadata to commit where one applies, and the command that installs them.
 */
export const shareDoc = (result: ShareWorkspaceDocument): Lines =>
  recordDoc({
    tone: result.availability === "available" ? "neutral" : "warn",
    verdict: `${count(result.extensions.length, "extension")} ${result.availability === "available" ? "available to share" : "selected for sharing"}`,
    facts: result.availability === "available" ? [] : ["origin unavailable"],
    fields: [{ label: "Origin", value: result.origin }],
    ...(result.packageMetadata === undefined
      ? {}
      : {
          sections: [
            {
              title: `Optional ${result.packageMetadata.ecosystem} metadata for ${result.packageMetadata.location}`,
              children: [textFormat.raw({ content: result.packageMetadata.content })],
            },
          ],
        }),
    next: [{ description: "Run in the recipient project", cmd: result.installCommand }],
  });
