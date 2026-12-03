/**
 * Unit tests for source-parser module.
 *
 * Tests classification of input strings into InputPattern types.
 */

import { describe, expect, it } from "@effect/vitest";
import { fc as FastCheck, it as fastCheckIt } from "@fast-check/vitest";
import * as Option from "effect/Option";
import { extensionName, handle, versionRange } from "../test-helpers.js";
import { type InputPattern, parseInputPattern } from "./parser.js";

describe("parseInputPattern", () => {
  describe("classification", () => {
    const expectSome = (input: string, expected: InputPattern) => {
      const result = parseInputPattern(input);
      expect(Option.isSome(result)).toBe(true);
      expect(Option.getOrThrow(result).pattern).toEqual(expected);
      expect(Option.getOrThrow(result).originalInput).toBe(input);
    };

    const expectNone = (input: string) => {
      expect(Option.isNone(parseInputPattern(input))).toBe(true);
    };

    it("classifies @owner/mcps/name@constraint as registry-pattern-input", () => {
      expectSome("@myorg/mcps/server-a@^1.2.3", {
        pattern: "registry-pattern-input",
        sourceName: Option.none(),
        type: Option.some("mcps"),
        owner: handle("@myorg"),
        name: Option.some(extensionName("server-a")),
        versionRange: Option.some(versionRange("^1.2.3")),
      });
    });

    it("classifies @owner/{type} as registry-pattern-input with no name", () => {
      expectSome("@myorg/skills", {
        pattern: "registry-pattern-input",
        sourceName: Option.none(),
        type: Option.some("skills"),
        owner: handle("@myorg"),
        name: Option.none(),
        versionRange: Option.none(),
      });
    });

    fastCheckIt.prop(
      {
        protocol: FastCheck.constantFrom("http", "https"),
        user: FastCheck.stringMatching(/^[a-z][a-z0-9]{0,12}$/),
        port: FastCheck.integer({ min: 1, max: 65_535 }),
        owner: FastCheck.stringMatching(/^[a-z][a-z0-9-]{0,12}$/),
        repo: FastCheck.stringMatching(/^[a-z][a-z0-9-]{0,12}$/),
      },
      { numRuns: 100, seed: 0x41584d },
    )(
      "classifies credentialed URLs with ports as URLs rather than SCP addresses",
      ({ protocol, user, port, owner, repo }) => {
        const input = `${protocol}://${user}@github.com:${port}/${owner}/${repo}.git`;
        expectSome(input, { pattern: "url-input", url: new URL(input) });
      },
    );

    it("does not interpret ordinary three-segment paths as GitHub coordinates", () => {
      expectNone("owner/repo/path");
    });

    it("classifies a workspace locator before URL parsing", () => {
      expectSome("workspace:@myorg/mcps/server-a", {
        pattern: "workspace-pattern-input",
        owner: handle("@myorg"),
        type: "mcp-server",
        name: extensionName("server-a"),
      });
    });
  });
});
