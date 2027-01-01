import { describe, expect, it } from "vitest";

import { commitHistoryFindings, parseHistory } from "./check-commit-history.js";

const sha = "a".repeat(40);
const other = "b".repeat(40);
const tracker = ["A", "XM"].join("");
const privateRepository = ["github.com", "agentxm", "agentxm-internal"].join("/");
const privateWorkspace = ["linear.app", "agentxm"].join("/");

describe("commit history", () => {
  it.each([
    ["standalone identifier", `Fix sync (${tracker}-12)`],
    ["embedded identifier", `Fix sync x${tracker}-12y`],
    ["repository in the body", `Fix sync\n\nSee ${privateRepository}`],
    ["workspace in the body", `Fix sync\n\nSee ${privateWorkspace}`],
  ])("attributes a private %s to its commit alone or behind a clean tip", (_, message) => {
    const offending = { sha: other, parents: 1, message };
    const expected = [expect.stringMatching(/^b+ Fix sync.*private coordination context/u)];
    expect(commitHistoryFindings([offending])).toEqual(expected);

    const commits = parseHistory(
      `${sha}\n${other}\nUpgrade the axm-cli package\n\0\n${other}\n\n${message}\n\0`,
    );
    expect(commitHistoryFindings(commits)).toEqual(expected);
  });

  it("allows a public package name in a clean history", () => {
    expect(
      commitHistoryFindings([{ sha, parents: 1, message: "Upgrade the axm-cli package" }]),
    ).toEqual([]);
  });

  it("parses git log records with parents and multi-line bodies", () => {
    expect(
      parseHistory(`${sha}\n${other}\nSubject\n\nBody\n\0\n${other}\n${sha} ${other}\nMerge\n\0`),
    ).toEqual([
      { sha, parents: 1, message: "Subject\n\nBody\n" },
      { sha: other, parents: 2, message: "Merge\n" },
    ]);
  });
});
