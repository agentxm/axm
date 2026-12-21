import { readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

it.effect(
  "authors can reach the set guidance from Agent Extension Engineering and from the decisions that reveal an overlap",
  () =>
    Effect.sync(() => {
      const skill = readFileSync(
        new URL("../skills/agent-extension-engineering/src/SKILL.md", import.meta.url),
        "utf8",
      );
      const route = skill.match(/^\|[^|]*relationships among extensions[^|]*\|\s*`([^`]+)`/im)?.[1];
      if (!route)
        throw new Error(
          "Agent Extension Engineering has no guidance route for relationships among extensions",
        );

      const bundle = new URL("../knowledge/agent-extension-engineering/src/", import.meta.url);
      const guide = new URL(route + ".md", bundle);
      const content = readFileSync(guide, "utf8");
      expect(content).toMatch(/^## Trace a change$/m);
      expect(content).toMatch(/^## Trace a request$/m);
      for (const entry of [
        "guides/index.md",
        "guides/choosing-extensions.md",
        "patterns/neighboring-intent.md",
        "guides/composing-packs.md",
        "guides/reviewing-extensions.md",
      ]) {
        const entryUrl = new URL(entry, bundle);
        const links = readFileSync(entryUrl, "utf8").matchAll(/\]\([^)#]+\.md(?=[)#])/g);
        const destinations = Array.from(links, ([match]) => new URL(match.slice(2), entryUrl).href);
        expect(destinations, entry).toContain(guide.href);
      }
    }),
);
