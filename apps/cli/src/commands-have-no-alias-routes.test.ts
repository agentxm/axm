import { describe, expect, it } from "@effect/vitest";

import { collectCommandAliases } from "./test-support/command-tree-test-helpers.js";

describe("Command alias routes", () => {
  it("no registered command carries an alias route before launch", () => {
    expect(collectCommandAliases()).toEqual(new Map());
  });
});
