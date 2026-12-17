/**
 * The argv a refused targeted update tells a person to type.
 *
 * The refusal and its blocker are the lifecycle feature's — stated by
 * `cli/update/bundled-source-routes-to-recovery` and the ownership rules
 * beside it. What a person types to recover is this adapter's, because only
 * the adapter knows how its own routes are spelled, so the exact commands are
 * asserted here beside the table that renders them.
 */

import { describe, expect, it } from "@effect/vitest";

import { suggestionsForScope } from "../shared/scoped-command.js";
import {
  type TargetedUpdateBlocker,
  type TargetedUpdatePublicContext,
} from "@agentxm/workspace-kernel/resolution";

import { blockerSuggestions } from "./handler.js";

const contextFor = (blocker: TargetedUpdateBlocker): TargetedUpdatePublicContext => ({
  target: { type: "skill", name: "axm", fqn: "@agentxm/skills/axm" },
  ownership: "direct-only",
  activation: "enabled",
  authority: "blocked",
  packs: [],
  memberClosure: [],
  effects: {
    settings: "unchanged",
    acceptedResolution: "unchanged",
    canonical: "unchanged",
    projection: "unchanged",
    packRoot: "unchanged",
    packManifest: "unchanged",
  },
  relevantProblems: [],
  blocker,
});

describe("targeted update blocker suggestions", () => {
  it("scopes pack repairs to their routes and preserves both positional identities", () => {
    const context = contextFor("constraint-conflict");
    const packs = (["workspace", "registry"] as const).map((source) => ({
      fqn: `@acme/packs/${source}`,
      source,
      memberSource: "registry" as const,
      enabled: true,
      constraint: "^1.0.0",
    }));
    const actions = suggestionsForScope(
      blockerSuggestions({ ...context, packs }),
      "user",
      ([route]) => route === "update",
      "../my project",
    );
    expect(actions.map(({ cmd }) => cmd)).toEqual([
      "axm packs add --directory '../my project' @acme/packs/workspace @agentxm/skills/axm",
      "axm update --directory '../my project' --scope user @acme/packs/registry",
    ]);
  });

  it("keeps the requested version unless the pack owns the constraint", () => {
    const source = "@agentxm/skills/axm@^1.2.0";
    const next = (blocker: TargetedUpdateBlocker) =>
      suggestionsForScope(blockerSuggestions(contextFor(blocker), source), "project", () => true)[0]
        ?.cmd;
    expect(next("not-desired")).toBe(`axm install ${source}`);
    expect(next("stale-plan")).toBe(`axm update ${source}`);
    expect(next("pack-owned-constraint")).toBe("axm update @agentxm/skills/axm");
  });

  it("offers the bundled reinstall for a source embedded in the executable", () => {
    expect(
      suggestionsForScope(
        blockerSuggestions(contextFor("bundled-source")),
        "user",
        (path) => path.join(" ") === "skills install",
      ),
    ).toEqual([
      {
        description: "Reinstall the compatible skill embedded in this AXM executable",
        cmd: "axm skills install --bundled --scope user @agentxm/skills/axm",
      },
    ]);
  });
});
