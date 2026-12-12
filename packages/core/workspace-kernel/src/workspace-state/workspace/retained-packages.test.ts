import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import type {
  GitHostedSkillRef,
  HttpSkillRef,
} from "@agentxm/extension-model/unstable/extensions/refs/skill";
import { HttpArtifactSnapshotSchema } from "@agentxm/extension-model/unstable/sources/http-artifact";
import { LOCK_ENTRY_SCHEMA_BY_TYPE } from "../desired/lockfile/schema.js";
import { extensionName } from "../testing.js";
import { encodeSourcePath } from "./source-address.js";
import {
  packageBoundaries,
  retainedBindingMatchesRef,
  validatePackageAddressClaims,
} from "./retained-packages.js";

const claim = (packageKey: string, segments: ReadonlyArray<string>) => ({
  packageKey,
  address: Result.getOrThrow(encodeSourcePath(segments)),
});

it("keeps earlier owners visible when a package also claims a parent", () => {
  const boundaries = packageBoundaries("/", (left, right) => left.packageKey === right.packageKey);
  const first = { packageKey: "first", address: "/d/z" };
  const parent = { packageKey: "first", address: "/d" };
  expect(boundaries.add(first, first.address)).toBeUndefined();
  expect(boundaries.add(parent, parent.address)).toBeUndefined();
  expect(boundaries.add({ packageKey: "other", address: "/d/z/nested" }, "/d/z/nested")).toBe(
    first,
  );
  expect(boundaries.add({ packageKey: "other", address: "/d/a" }, "/d/a")).toBe(parent);
});

describe("portable retained package claims", () => {
  it("names the earliest overlapping package before any later invalid claim", () => {
    const first = claim("first", ["example.test", "repo", "z"]);
    const overlap = claim("parent", ["example.test", "REPO"]);
    const claims = [
      first,
      first,
      claim("prefix", ["example.test", "repo-other"]),
      claim("second", ["example.test", "repo", "a"]),
    ];
    expect(Result.getOrThrow(validatePackageAddressClaims(claims))).toEqual([
      first,
      ...claims.slice(2),
    ]);
    const outcome = validatePackageAddressClaims([
      ...claims,
      overlap,
      { packageKey: "invalid", address: ".." },
    ]);
    expect(Result.isFailure(outcome) && outcome.failure.detail).toContain(
      "first at example.test/repo/z and parent at example.test/REPO",
    );
  });

  it("does not merge different portable spellings for the same package", () => {
    expect(
      Result.isFailure(
        validatePackageAddressClaims([
          claim("one", ["example.test", "repo"]),
          claim("one", ["example.test", "REPO"]),
        ]),
      ),
    ).toBe(true);
  });

  it.each([
    [
      ["example.test", "repo"],
      ["example.test", "repo", "nested"],
    ],
    [
      ["example.test", "repo", "nested"],
      ["example.test", "repo"],
    ],
    [
      ["example.test", "café"],
      ["example.test", "cafe\u0301"],
    ],
  ])("refuses distinct source authorities at overlapping portable addresses", (left, right) => {
    expect(
      Result.isFailure(validatePackageAddressClaims([claim("left", left), claim("right", right)])),
    ).toBe(true);
  });
});

const decodeSkillLockEntry = Schema.decodeUnknownSync(LOCK_ENTRY_SCHEMA_BY_TYPE.skill);
const decodeSnapshot = Schema.decodeUnknownSync(HttpArtifactSnapshotSchema);
const treeIntegrity = `sha256-tree-v2:${"0".repeat(64)}`;
const acceptedTree = "c".repeat(40);
const skill = {
  name: extensionName("review"),
  description: Option.none(),
  metadata: Option.none(),
};

const gitRef = (gitCommitSha: string, gitTreeSha: string) =>
  ({
    type: "skill",
    refType: "git-hosted",
    source: {
      type: "git",
      url: new URL("https://github.com/acme/extensions.git"),
      ref: Option.none(),
      subPath: Option.none(),
    },
    name: extensionName("review"),
    location: "file:///checkout",
    gitCommitSha,
    gitTreeSha,
    skill,
  }) satisfies GitHostedSkillRef;

const snapshot = (digit: string) =>
  decodeSnapshot({
    format: "zip",
    url: "https://downloads.example/review.zip",
    digest: `sha256:${digit.repeat(64)}`,
  });

const httpRef = (accepted: ReturnType<typeof snapshot>) =>
  ({
    type: "skill",
    refType: "http",
    source: { type: "http", url: new URL("https://downloads.example/review.zip"), kind: "archive" },
    name: extensionName("review"),
    location: "file:///download",
    sourcePath: ".",
    snapshot: accepted,
    portable: true,
    skill,
  }) satisfies HttpSkillRef;

const gitEntry = decodeSkillLockEntry({
  source: { type: "git", url: "https://github.com/acme/extensions.git" },
  identity: { name: "review" },
  resolved: { commit: "a".repeat(40), tree: acceptedTree },
  treeIntegrity,
});

const httpEntry = decodeSkillLockEntry({
  source: {
    type: "http",
    url: "https://downloads.example/review.zip",
    kind: "archive",
    path: ".",
    portable: true,
  },
  identity: { name: "review" },
  resolved: {
    format: "zip",
    url: "https://downloads.example/review.zip",
    digest: `sha256:${"a".repeat(64)}`,
  },
  treeIntegrity,
});

describe("retained binding snapshot match", () => {
  it("refuses a git ref at another commit", () => {
    expect(retainedBindingMatchesRef(gitEntry, gitRef("b".repeat(40), acceptedTree))).toBe(false);
  });

  it("refuses an HTTP snapshot with another digest", () => {
    expect(retainedBindingMatchesRef(httpEntry, httpRef(snapshot("b")))).toBe(false);
  });
});
