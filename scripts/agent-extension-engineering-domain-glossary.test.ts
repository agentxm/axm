import { readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

it.effect(
  "glossary authors and term readers can follow distinct routes in Agent Extension Engineering",
  () =>
    Effect.sync(() => {
      const skill = readFileSync(
        new URL("../skills/agent-extension-engineering/src/SKILL.md", import.meta.url),
        "utf8",
      );
      const bundle = new URL("../knowledge/agent-extension-engineering/src/", import.meta.url);
      const routes = Array.from(skill.matchAll(/^\| ([^|]+)\|\s*`([^`]+)`\s*\|$/gm));

      function readRoute(intent: RegExp) {
        const route = routes.find(([, cue = ""]) => intent.test(cue))?.[2];
        if (!route) throw new Error(`Missing engineering skill route for ${intent}`);
        return readFileSync(new URL(route + ".md", bundle), "utf8");
      }

      const design = readRoute(/(?:design|maintain).*glossary/i);
      for (const variant of ["LLM-drafted", "Computationally derived", "Hand-authored"]) {
        expect(design).toContain(variant);
      }
      expect(readRoute(/(?:define|distinguish).*terms/i)).toMatch(/^### Open agent$/m);
    }),
);
