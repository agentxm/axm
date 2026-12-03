import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { describe, expect, it } from "@effect/vitest";
import * as Result from "effect/Result";
import * as Option from "effect/Option";
import { handle } from "../testing.js";
import { acquiredPackageRelativePath } from "./extension-paths.js";

describe("acquired source coordinates", () => {
  it.each([
    ["https://github.com/acme/extensions.git", "github.com/acme/extensions"],
    [
      "ssh://git@gitlab.example:2222/engineering/platform/extensions.git",
      "gitlab.example~3a2222/engineering/platform/extensions",
    ],
  ])("places %s under its complete repository address", (url, expected) => {
    expect(
      Result.getOrThrow(
        acquiredPackageRelativePath(
          {
            refType: "git-hosted",
            owner: handle("@someone-else"),
            source: {
              type: "git",
              url: new URL(url),
              ref: Option.some("main"),
              subPath: Option.none(),
            },
            sourcePath: "skills/review",
          },
          "skills",
          "review",
        ),
      ),
    ).toBe(`${expected}/skills/review`);
  });

  it("uses Registry endpoints independently of aliases", () => {
    const locate = (endpoint: string, alias: string) =>
      Result.getOrThrow(
        acquiredPackageRelativePath(
          {
            refType: "registry",
            owner: handle("@acme"),
            source: {
              type: "registry",
              name: alias,
              location: decodeRegistryEndpointSync(endpoint),
              owner: Option.none(),
            },
          },
          "skills",
          "review",
        ),
      );
    expect(locate("https://team-a.registry.example", "first")).toBe(
      locate("https://team-a.registry.example/", "renamed"),
    );
    expect(locate("https://team-a.registry.example", "first")).toBe(
      "team-a.registry.example/@acme/skills/review",
    );
    expect(locate("https://team-b.registry.example", "first")).toBe(
      "team-b.registry.example/@acme/skills/review",
    );
    expect(locate("file:///srv/registry", "local")).toBe(
      "_local/absolute/root/srv/registry/@acme/skills/review",
    );
  });

  it.each([
    [
      "https://downloads.example/extensions.zip",
      "archive" as const,
      "plugins/review",
      undefined,
      "downloads.example/extensions.zip/plugins/review",
    ],
    [
      "https://downloads.example/index.json",
      "index" as const,
      ".",
      "review",
      "downloads.example/index.json/review",
    ],
  ])("places logical HTTP resource %s", (url, kind, sourcePath, entry, expected) => {
    expect(
      Result.getOrThrow(
        acquiredPackageRelativePath(
          {
            refType: "http",
            source: {
              type: "http",
              url: new URL(url),
              kind,
              ...(entry === undefined ? {} : { entry }),
            },
            sourcePath,
            portable: true,
          },
          "skills",
          "review",
        ),
      ),
    ).toBe(expected);
  });
});
