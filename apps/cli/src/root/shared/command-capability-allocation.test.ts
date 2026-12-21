import * as fs from "node:fs";
import { fileURLToPath } from "node:url";
import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { rootCommand } from "../../app.js";
import {
  collectHelpFiles,
  formatCommandPath,
} from "../../test-support/command-tree-test-helpers.js";
import { registeredCommandCapabilities } from "./command-capabilities.js";

/**
 * Every registered command node declares its interaction capabilities, each
 * declaration agrees with the flags its rendered help lists, every assessment
 * route owns a preview-purity specification, and every advance-approval route
 * has a purpose fixture.
 *
 * Supersedes the retired specification identity
 * `system/architecture/every-command-declares-interaction-capabilities`
 * (see `specs/axm.system.spec.md`).
 */

const requirementDirectory = fileURLToPath(
  new URL("../../../../../specs/requirements/cli/", import.meta.url),
);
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
    const supported = new Set<string>();
    for (const file of fs.globSync("**/preview-is-pure.requirement.spec.md", {
      cwd: requirementDirectory,
    })) {
      supported.add("cli/" + file.replaceAll("\\", "/").replace(".requirement.spec.md", ""));
      const text = fs.readFileSync(
        new URL("../../../../../specs/requirements/cli/" + file, import.meta.url),
        "utf8",
      );
      for (const [, id] of text.matchAll(/Supersedes `(cli\/[^`]+\/preview-is-pure)`/gu)) {
        if (id !== undefined) supported.add(id);
      }
    }
    for (const route of previewRoutes) {
      const identity =
        formatCommandPath(route.path) === "axm init"
          ? "cli/setup/preview-is-pure"
          : ["cli", ...route.path, "preview-is-pure"].join("/");
      if (!supported.has(identity)) missing.push(identity);
    }
    expect(missing).toEqual([]);
    expect(previewRoutes.length).toBeGreaterThan(60);
  });

  it("every advance-approval route has a purpose fixture in the confirmation-flag tests", () => {
    const source = fs.readFileSync(
      new URL("./confirmation-flags-have-a-supported-purpose.test.ts", import.meta.url),
      "utf8",
    );
    const unnamed = preapprovalRoutes
      .map((route) => formatCommandPath(route.path))
      .filter((spelling) => !source.includes(`"${spelling}"`));
    expect(unnamed).toEqual([]);
    expect(preapprovalRoutes.length).toBeGreaterThan(0);
  });
});
