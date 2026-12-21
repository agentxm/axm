import { readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

it.effect(
  "a reviewer following the skill can reach the three review lenses, the decision indexes, and the judgment principle",
  () =>
    Effect.sync(() => {
      const skill = readFileSync(
        new URL("../skills/agent-extension-engineering/src/SKILL.md", import.meta.url),
        "utf8",
      );
      const bundle = new URL("../knowledge/agent-extension-engineering/src/", import.meta.url);
      const route = skill.match(/^\|\s*Review\b[^|]*\|\s*`([^`]+)`/im)?.[1];
      if (!route)
        throw new Error("Agent Extension Engineering has no route for reviewing an extension");

      const guide = new URL(route + ".md", bundle);
      const guidance = readFileSync(guide, "utf8");
      for (const lens of ["Issue", "Improvement", "Pruning"]) {
        expect(guidance).toMatch(new RegExp("^\\|\\s*" + lens + "\\s*\\|", "m"));
      }
      const destinations = Array.from(
        guidance.matchAll(/\]\([^)#]+\.md\)/g),
        (match) => new URL(match[0].slice(2, -1), guide).href,
      );
      expect(destinations).toContain(new URL("principles/preserve-agent-judgment.md", bundle).href);
      const decisions = new URL("patterns/review-the-decisions-an-artifact-makes.md", bundle);
      expect(destinations).toContain(decisions.href);
      expect(readFileSync(decisions, "utf8").replace(/\s+/gu, " ")).toContain(
        "Two matches still need a choice before an edit",
      );
      for (const index of ["guides/index.md", "patterns/index.md"]) {
        const destination = new URL(index, bundle);
        expect(destinations).toContain(destination.href);
        expect(readFileSync(destination, "utf8")).toMatch(/\]\([^)]+\.md\)/);
      }
    }),
);
