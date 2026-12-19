import * as fs from "node:fs";
import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { rootCommand } from "../../app.js";
import {
  collectHelpFiles,
  formatCommandPath,
} from "../../test-support/command-tree-test-helpers.js";
import { registeredCommandCapabilities } from "./command-capabilities.js";

import {
  owningSpecification,
  specificationFileFor,
} from "../../test-support/specification-index.js";

/**
 * Every registered command node declares its interaction capabilities, each
 * declaration agrees with the flags its rendered help lists, every assessment
 * route owns a preview-purity specification, and every advance-approval route
 * has a purpose fixture.
 *
 * Supersedes the retired specification identity
 * `system/architecture/every-command-declares-interaction-capabilities`
 * (see `specifications/disposition-ledger.json`).
 */

const PURPOSE_IDENTITY = "cli/confirmation-flags-have-a-supported-purpose";
const REQUIREMENT_LITERAL = /requirement:\s*"([^"]+)"/u;

const registered = registeredCommandCapabilities(rootCommand);
const previewRoutes = registered.filter((entry) => entry.capabilities?.preview === true);
const preapprovalRoutes = registered.filter(
  (entry) => (entry.capabilities?.preapproval ?? null) !== null,
);

describe("Command interaction capability declarations", () => {
  it("every registered command node declares its interaction capabilities", () => {
    const undeclared = registered
      .filter((entry) => entry.capabilities === undefined)
      .map((entry) => formatCommandPath(entry.path));
    expect(undeclared).toEqual([]);
    expect(registered.length).toBeGreaterThan(100);
  });

  it.effect("rendered help lists exactly the flags each declaration names", () =>
    Effect.gen(function* () {
      const helpFiles = yield* collectHelpFiles();
      const disagreements: Array<string> = [];
      for (const entry of registered) {
        const spelling = formatCommandPath(entry.path);
        const capabilities = entry.capabilities;
        if (capabilities === undefined) continue;
        const doc = helpFiles.get(spelling);
        if (doc === undefined) {
          disagreements.push(`${spelling}: no rendered help`);
          continue;
        }
        const flags = new Set(doc.flags.map((flag) => `--${flag.name}`));
        if (flags.has("--preview") !== capabilities.preview) {
          disagreements.push(
            `${spelling}: help ${flags.has("--preview") ? "lists" : "omits"} --preview`,
          );
        }
        if (flags.has("--yes") !== (capabilities.preapproval !== null)) {
          disagreements.push(`${spelling}: help ${flags.has("--yes") ? "lists" : "omits"} --yes`);
        }
        if (
          typeof capabilities.effect === "object" &&
          !flags.has(`--${capabilities.effect.when}`)
        ) {
          disagreements.push(
            `${spelling}: declared mode --${capabilities.effect.when} is not a parsed flag`,
          );
        }
      }
      expect(disagreements).toEqual([]);
    }),
  );

  it("every assessment route owns a preview-purity specification", () => {
    const missing: Array<string> = [];
    for (const route of previewRoutes) {
      // A route rename preserves the requirement's stable identity.
      const identity =
        formatCommandPath(route.path) === "axm init"
          ? "cli/setup/preview-is-pure"
          : ["cli", ...route.path, "preview-is-pure"].join("/");
      // The obligation is that the identity is owned exactly once. A
      // specification is authored beside the source it binds, so the file may
      // live under `specifications/` or in its owning package; and an identity
      // a consolidation retired is owned by the successor whose `supersedes`
      // names it.
      const owner = owningSpecification(identity);
      if (owner === undefined) {
        missing.push(`${formatCommandPath(route.path)}: no specification declares ${identity}`);
        continue;
      }
      const declared = REQUIREMENT_LITERAL.exec(fs.readFileSync(owner.file, "utf8"))?.[1];
      if (declared !== owner.identity) {
        missing.push(`${formatCommandPath(route.path)}: declares ${declared ?? "no identity"}`);
      }
    }
    expect(missing).toEqual([]);
    expect(previewRoutes.length).toBeGreaterThan(60);
  });

  it("every advance-approval route has a purpose fixture in the confirmation-flag specification", () => {
    const purposeFile = specificationFileFor(PURPOSE_IDENTITY);
    if (purposeFile === undefined) {
      throw new Error(`No specification declares ${PURPOSE_IDENTITY}`);
    }
    const source = fs.readFileSync(purposeFile, "utf8");
    const unnamed = preapprovalRoutes
      .map((route) => formatCommandPath(route.path))
      .filter((spelling) => !source.includes(`"${spelling}"`));
    expect(unnamed).toEqual([]);
    expect(preapprovalRoutes.length).toBeGreaterThan(0);
  });
});
