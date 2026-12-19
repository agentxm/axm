import { describe, expect, it } from "vitest";

import { commitHistoryFindings, parseHistory } from "./check-commit-history.js";

const sha = "a".repeat(40);
const commit = (message: string, parents = 1) => ({ sha, parents, message });

describe("commit history", () => {
  it("keeps private coordination context out of every public commit message", () => {
    const tracker = ["A", "XM"].join("");
    const privateRepository = ["github.com", "agentxm", "agentxm-internal"].join("/");
    expect(commitHistoryFindings([commit(`Fix sync (${tracker}-12)`)])).toHaveLength(1);
    expect(commitHistoryFindings([commit(`Fix sync x${tracker}-12y`)])).toHaveLength(1);
    expect(commitHistoryFindings([commit(`Fix sync\n\nSee ${privateRepository}`)])).toHaveLength(1);
    expect(commitHistoryFindings([commit("Upgrade the axm-cli package")])).toEqual([]);
  });

  it("parses git log records with parents and multi-line bodies", () => {
    const other = "b".repeat(40);
    expect(
      parseHistory(`${sha}\n${other}\nSubject\n\nBody\n\0\n${other}\n${sha} ${other}\nMerge\n\0`),
    ).toEqual([
      { sha, parents: 1, message: "Subject\n\nBody\n" },
      { sha: other, parents: 2, message: "Merge\n" },
    ]);
  });
});
