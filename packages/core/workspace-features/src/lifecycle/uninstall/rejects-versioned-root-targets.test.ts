import { renderSuggestedAction } from "@agentxm/workspace-kernel/operations";
import * as Result from "effect/Result";
import { describe, expect, it } from "@effect/vitest";

import { resolveRootUninstallIntent } from "../index.js";

describe("Root uninstall identity", () => {
  for (const type of ["skills", "mcps", "subagents", "rules", "hooks", "knowledge", "packs"]) {
    for (const version of ["1.2.3", "^1.2.3", "*", ""]) {
      it(`refuses ${type} with version suffix @${version}`, () => {
        const fqn = `@acme/${type}/review`;
        const failure = resolveRootUninstallIntent(`${fqn}@${version}`).pipe(
          Result.flip,
          Result.getOrThrow,
        );
        expect(failure.category).toBe("usage");
        expect(failure.detail).toContain("unversioned");
        expect(failure.recover).toContain("@<handle>/<plural-type>/<name>");
        expect(failure.suggestions?.map(renderSuggestedAction)).toEqual([
          { description: "Remove the configured extension", cmd: `axm uninstall ${fqn}` },
        ]);
      });
    }
  }
});
