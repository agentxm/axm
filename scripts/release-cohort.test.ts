import { describe, expect, it } from "@effect/vitest";

import { type CohortSnapshot, resolveReleaseCohort } from "./release-cohort.js";

type FileTree = Readonly<Record<string, string>>;

const snapshotOf = (files: FileTree): CohortSnapshot => ({
  describe: "fixture",
  listProjectFiles: () => Object.keys(files).filter((path) => path.endsWith("project.json")),
  read: (path) => {
    const content = files[path];
    if (content === undefined) throw new Error(`Missing ${path} in fixture.`);
    return content;
  },
});

const project = (name: string, tags: readonly string[]) => JSON.stringify({ name, tags });
const manifest = (name: string, dependencies: Readonly<Record<string, string>> = {}) =>
  JSON.stringify({ name, dependencies });

describe("release cohort derivation", () => {
  it("selects only the projects the release tag declares", () => {
    const cohort = resolveReleaseCohort(
      snapshotOf({
        "packages/model/project.json": project("model", ["release:cli"]),
        "packages/model/package.json": manifest("@scope/model"),
        "packages/tool/project.json": project("tool", ["internal"]),
        "packages/tool/package.json": manifest("@scope/tool"),
      }),
    );

    expect(cohort.map(({ name }) => name)).toEqual(["@scope/model"]);
  });

  it("orders optional platform packages before their consumer even when the name sorts later", () => {
    const cohort = resolveReleaseCohort(
      snapshotOf({
        "apps/cli/project.json": project("cli", ["release:cli"]),
        "apps/cli/package.json": JSON.stringify({
          name: "axm.sh",
          optionalDependencies: { "zz-native": "workspace:*" },
        }),
        "distribution/host/project.json": project("native", ["release:cli"]),
        "distribution/host/package.json": manifest("zz-native"),
      }),
    );
    expect(cohort.map(({ name }) => name)).toEqual(["zz-native", "axm.sh"]);
  });

  it("orders every member after the cohort members it depends on", () => {
    const cohort = resolveReleaseCohort(
      snapshotOf({
        // Declared consumer-first so the order cannot come from input order.
        "apps/cli/project.json": project("cli", ["release:cli"]),
        "apps/cli/package.json": manifest("axm.sh", {
          "@scope/client": "workspace:*",
          "external-dep": "^1.0.0",
        }),
        "packages/client/project.json": project("client", ["release:cli"]),
        "packages/client/package.json": manifest("@scope/client", {
          "@scope/model": "workspace:*",
        }),
        "packages/model/project.json": project("model", ["release:cli"]),
        "packages/model/package.json": manifest("@scope/model"),
      }),
    );

    expect(cohort.map(({ name }) => name)).toEqual(["@scope/model", "@scope/client", "axm.sh"]);
  });
});
