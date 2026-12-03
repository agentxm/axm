import * as Schema from "effect/Schema";
import { describe, expect, it } from "vitest";
import { NativeReadLocationSchema } from "./schema.js";

describe("native reader location schema", () => {
  const decodeLocation = Schema.decodeUnknownSync(NativeReadLocationSchema, {
    onExcessProperty: "error",
  });
  const location = {
    scope: "project",
    root: "project",
    path: ".agents/skills",
    shape: "directory",
    role: "primary",
    status: "canonical",
    applicability: { kind: "always" },
    provenance: { kind: "capability-sources" },
  };
  it("refuses cross-scope roots and escaping path spellings", () => {
    expect(() => decodeLocation({ ...location, root: "home" })).toThrow("root");
    expect(() => decodeLocation({ ...location, scope: "user" })).toThrow("root");
    for (const path of [
      "/outside",
      "\\outside",
      "~/.skills",
      "C:\\skills",
      "C:skills",
      "../skills",
      "native/../../skills",
      "native\\..\\skills",
    ]) {
      expect(() => decodeLocation({ ...location, path })).toThrow("path");
    }
    expect(() =>
      decodeLocation({
        ...location,
        scope: "user",
        root: "home",
        configRootRelativePath: "../skills",
      }),
    ).toThrow("configRootRelativePath");
  });
});
