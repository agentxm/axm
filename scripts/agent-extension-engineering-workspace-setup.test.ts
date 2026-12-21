import { readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

it.effect(
  "Agent Extension Engineering, the guide index, and the review guide lead to the same workspace guidance",
  () =>
    Effect.sync(() => {
      const skill = readFileSync(
        new URL("../skills/agent-extension-engineering/src/SKILL.md", import.meta.url),
        "utf8",
      );
      const route = skill.match(/^\|[^|]*workspace setup[^|]*\|\s*`([^`]+)`/im)?.[1];
      if (!route)
        throw new Error("Agent Extension Engineering has no guidance route for a workspace setup");

      const bundle = new URL("../knowledge/agent-extension-engineering/src/", import.meta.url);
      const workspaceGuide = new URL(route + ".md", bundle);
      const guidance = readFileSync(workspaceGuide, "utf8");
      expect(guidance).toContain("](verification.md)");
      expect(guidance).toContain("`axm` skill");
      for (const entry of ["guides/index.md", "guides/reviewing-extensions.md"]) {
        const entryUrl = new URL(entry, bundle);
        const links = readFileSync(entryUrl, "utf8").matchAll(/\]\([^)#]+\.md(?=[)#])/g);
        const destinations = Array.from(links, ([match]) => new URL(match.slice(2), entryUrl).href);
        expect(destinations, entry).toContain(workspaceGuide.href);
      }
    }),
);
