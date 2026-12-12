import { describe, expect, it } from "@effect/vitest";
import * as Result from "effect/Result";
import * as Option from "effect/Option";
import {
  forgeCloneUrl,
  forgeCoordinateFromGitUrl,
  isForgePrefix,
  parseForgeBrowserUrl,
  parseForgeCoordinate,
  printForgeCoordinate,
  printForgeCoordinateBody,
} from "./forge-grammar.js";

describe("Forge coordinates", () => {
  it("retains a GitLab subgroup, path and revision across browser, shorthand and clone forms", () => {
    const coordinate = Option.getOrThrow(
      parseForgeBrowserUrl(
        new URL("https://gitlab.com/acme/infra/tools/-/tree/main/skills/review"),
      ),
    );
    const body = "acme/infra/tools//skills/review@main";
    expect(printForgeCoordinateBody(coordinate)).toBe(body);
    expect(printForgeCoordinate(coordinate)).toBe("gitlab:" + body);
    expect(parseForgeCoordinate("gitlab", body)).toEqual(Result.succeed(coordinate));
    const clone = forgeCloneUrl(coordinate);
    expect(clone.href).toBe("https://gitlab.com/acme/infra/tools.git");
    expect(
      forgeCoordinateFromGitUrl(clone, Option.some("main"), Option.some("skills/review")),
    ).toEqual(Option.some(coordinate));
  });

  it("distinguishes unrecognized hosts from malformed coordinates", () => {
    expect(isForgePrefix("unknown")).toBe(false);
    expect(parseForgeBrowserUrl(new URL("https://example.org/acme/tools"))).toEqual(Option.none());
    expect(Result.isFailure(parseForgeCoordinate("github", "tools"))).toBe(true);
  });
});
