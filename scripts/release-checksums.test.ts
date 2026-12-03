import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  EXPECTED_BINARY_ASSETS,
  EXPECTED_CONTENT_ASSETS,
  generateReleaseChecksums,
  validateReleaseAssets,
} from "./release-checksums.js";

const directories: Array<string> = [];

const fixtureDirectory = (): string => {
  const directory = mkdtempSync(join(tmpdir(), "axm-release-checksums-"));
  directories.push(directory);
  for (const name of EXPECTED_BINARY_ASSETS) {
    writeFileSync(join(directory, name), `contents:${name}`);
  }
  for (const name of EXPECTED_CONTENT_ASSETS) {
    writeFileSync(join(directory, name), `contents:${name}`);
  }
  return directory;
};

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("release checksums", () => {
  it("rejects unexpected and checksum-mismatched files", () => {
    const unexpected = fixtureDirectory();
    generateReleaseChecksums(unexpected);
    writeFileSync(join(unexpected, "extra"), "unexpected");
    expect(() => validateReleaseAssets(unexpected)).toThrow(/unexpected/u);

    const mismatched = fixtureDirectory();
    generateReleaseChecksums(mismatched);
    writeFileSync(join(mismatched, EXPECTED_BINARY_ASSETS[0]), "changed");
    expect(() => validateReleaseAssets(mismatched)).toThrow(/checksum mismatch/u);
  });
});
