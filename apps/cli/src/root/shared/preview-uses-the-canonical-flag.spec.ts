import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { describe, expect, it } from "@effect/vitest";

import { rootCommand } from "../../app.js";
import {
  collectHelpFiles,
  formatCommandPath,
} from "../../test-support/command-tree-test-helpers.js";
import { registeredCommandCapabilities } from "./command-capabilities.js";

import { defineSpecification } from "@agentxm/specification-metadata";
import { probeFlag } from "../../test-support/parser-probe.js";

export const specification = defineSpecification({
  requirement: "cli/preview-uses-the-canonical-flag",
  title: "Assessment uses its declared flag on every command",
  statement:
    "Commands that assess their change without applying it shall accept --preview. Commands without a --preview assessment shall reject that flag, every command that offers preapproval shall accept --yes while every command without one shall reject it, and rendered help shall list --preview and --yes on exactly the commands whose capabilities declare them. Preview help shall use the shared description Show what would change without applying it.",
  class: "functional",
  role: "interface",
  goals: ["machine-automation"],
  methods: ["contract"],
  derivedFrom: ["cli/command-help-is-complete"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const PREVIEW = "--preview";
const PREAPPROVAL = "--yes";

const routes = registeredCommandCapabilities(rootCommand).map(({ path, capabilities }) => ({
  path,
  preview: capabilities?.preview === true,
  preapproval: (capabilities?.preapproval ?? null) !== null,
}));

describe("The canonical assessment flag", () => {
  it.effect("is accepted by exactly the routes that assess", () =>
    Effect.gen(function* () {
      const disagreements: Array<string> = [];
      for (const route of routes) {
        const outcome = yield* probeFlag(route.path, PREVIEW);
        const expected = route.preview ? "accepted" : "unrecognized";
        if (outcome !== expected) {
          disagreements.push(
            `${formatCommandPath(route.path)}: ${outcome}, declaration says ${expected}`,
          );
        }
      }
      expect(disagreements).toEqual([]);
      expect(routes.filter((route) => route.preview).length).toBeGreaterThan(60);
    }),
  );

  // Preapproval is a second flag surface over the same declarations: a route
  // that cannot be preapproved must refuse --yes at parse time, not accept it
  // and ignore it.
  it.effect("is accepted by exactly the routes that offer preapproval", () =>
    Effect.gen(function* () {
      const disagreements: Array<string> = [];
      for (const route of routes) {
        const outcome = yield* probeFlag(route.path, PREAPPROVAL);
        const expected = route.preapproval ? "accepted" : "unrecognized";
        if (outcome !== expected) {
          disagreements.push(
            `${formatCommandPath(route.path)}: ${outcome}, declaration says ${expected}`,
          );
        }
      }
      expect(disagreements).toEqual([]);
      expect(routes.filter((route) => route.preapproval).length).toBeGreaterThan(0);
    }),
  );

  it.effect(
    "rendered help lists the assessment and approval flags on exactly the declaring routes",
    () =>
      Effect.gen(function* () {
        const helpFiles = yield* collectHelpFiles();
        const disagreements: Array<string> = [];
        for (const route of routes) {
          const spelling = formatCommandPath(route.path);
          const doc = helpFiles.get(spelling);
          if (doc === undefined) {
            disagreements.push(`${spelling}: no rendered help`);
            continue;
          }
          const flagNames = new Set(doc.flags.map((flag) => flag.name));
          if (route.preview) {
            expect(
              Option.getOrUndefined(
                doc.flags.find((flag) => flag.name === "preview")?.description ?? Option.none(),
              ),
            ).toBe("Show what would change without applying it");
          }
          if (flagNames.has("preview") !== route.preview) {
            disagreements.push(
              `${spelling}: help ${flagNames.has("preview") ? "lists" : "omits"} --preview`,
            );
          }
          if (flagNames.has("yes") !== route.preapproval) {
            disagreements.push(
              `${spelling}: help ${flagNames.has("yes") ? "lists" : "omits"} --yes`,
            );
          }
        }
        expect(disagreements).toEqual([]);
      }),
  );
});
