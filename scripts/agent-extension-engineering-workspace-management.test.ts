import { readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

it.effect("the skill and the bundle lead policy readers to the same guide", () =>
  Effect.sync(() => {
    const skill = readFileSync(
      new URL("../skills/agent-extension-engineering/src/SKILL.md", import.meta.url),
      "utf8",
    );
    const route = skill.match(/^\|[^|]*workspace drift[^|]*\|\s*`([^`]+)`/im)?.[1];
    if (!route)
      throw new Error("Agent Extension Engineering has no guidance route for workspace drift");
    const consumerRoute = skill.match(
      /^\|[^|]*deprecated[^|]*dependencies[^|]*\|\s*`([^`]+)`/im,
    )?.[1];
    expect(consumerRoute).toBe(route);

    const bundle = new URL("../knowledge/agent-extension-engineering/src/", import.meta.url);
    const guide = new URL(route + ".md", bundle);
    expect(readFileSync(guide, "utf8")).toContain("](workspace-setup.md)");
    for (const entry of ["glossary.md", "guides/index.md", "guides/workspace-setup.md"]) {
      const source = new URL(entry, bundle);
      const links = readFileSync(source, "utf8").matchAll(/\]\([^)#]+\.md(?=[)#])/g);
      const destinations = Array.from(links, ([match]) => new URL(match.slice(2), source).href);
      expect(destinations, entry).toContain(guide.href);
    }
  }),
);
