const releaseHeading = (version: string) => `## ${version} (`;

const extractReleaseNotesForVersion = (changelog: string, version: string): string => {
  const lines = changelog.split("\n");
  const startIndex = lines.findIndex((line) => line.startsWith(releaseHeading(version)));

  if (startIndex === -1) {
    throw new Error(`Could not find CHANGELOG entry for version ${version}.`);
  }

  const nextHeadingIndex = lines.findIndex(
    (line, index) => index > startIndex && line.startsWith("## "),
  );
  const endIndex = nextHeadingIndex === -1 ? lines.length : nextHeadingIndex;
  const releaseNotes = lines.slice(startIndex, endIndex).join("\n").trim();

  if (releaseNotes.length === 0) {
    throw new Error(`CHANGELOG entry for version ${version} is empty.`);
  }

  return releaseNotes;
};

/**
 * A GitHub Release's notes: the version's CHANGELOG entry, then a link to
 * `axm.sh/blog/releases/<version>`, which leads to the version's blog post
 * once one is published and back to this release until then.
 */
export const githubReleaseNotes = (changelog: string, version: string): string =>
  `${extractReleaseNotesForVersion(changelog, version)}\n\n[axm ${version} on the AXM blog](https://axm.sh/blog/releases/${version})`;
