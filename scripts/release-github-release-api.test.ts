import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { readGitHubReleaseByTag } from "./release-github-release-api.js";

const release = (tag: string, draft = false) => ({
  id: 123,
  tag_name: tag,
  target_commitish: "a".repeat(40),
  draft,
  prerelease: false,
  html_url: `https://example.test/releases/${tag}`,
});

describe("GitHub Release API readback", () => {
  it.effect("continues through complete pages until the exact draft tag is found", () =>
    Effect.gen(function* () {
      const pages: number[] = [];
      const firstPage = Array.from({ length: 100 }, (_, index) => release(`cli-v0.0.${index}`));
      expect(
        yield* readGitHubReleaseByTag({
          tag: "cli-v1.2.3",
          readPage: (page) =>
            Effect.sync(() => {
              pages.push(page);
              return page === 1 ? firstPage : [release("cli-v1.2.3", true)];
            }),
        }),
      ).toEqual({
        id: 123,
        targetCommitish: "a".repeat(40),
        draft: true,
        prerelease: false,
        url: "https://example.test/releases/cli-v1.2.3",
      });
      expect(pages).toEqual([1, 2]);
    }),
  );
});
