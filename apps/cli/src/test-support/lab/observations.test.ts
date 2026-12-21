import { describe, expect, it } from "vitest";

import {
  retryObserved,
  timing,
  transferObserved,
  transferSchedule,
  workspaceChanges,
} from "./observations.js";

describe("Evidence from one scenario run", () => {
  it("counts one silent interval for control bytes alone and both edges for a single change", () => {
    expect(timing([], 750)).toContain("first byte none · silent throughout 750ms");
    expect(timing([], 750, 10)).toContain("first byte 10ms · silent throughout 750ms");
    expect(timing([700], 750, 10)).toContain("initial silence 700ms · trailing silence 50ms");
    expect(timing([40, 80, 300], 500, 20)).toContain(
      "longest gap 220ms from 80ms · trailing silence 200ms",
    );
    expect(timing([501], 500)).toContain("after exit");
  });
  it("requires the failed check and the same subsequent successful request", () => {
    const failed = { method: "HEAD", path: "/v1/extensions/%40test/skills/review", status: 503 };
    const ok = { ...failed, status: 200 };
    expect(retryObserved([ok, failed])).toBe(false);
    expect(retryObserved([failed, { ...ok, method: "GET" }])).toBe(false);
    expect(retryObserved([failed, { ...ok, path: "/other" }])).toBe(false);
    expect(retryObserved([failed, ok])).toBe(true);
  });
  it("requires completed traffic and the observed pacing even when the screen stayed silent", () => {
    const steady = transferSchedule("install-steady");
    const stall = transferSchedule("install-stall");
    const archive = [{ method: "GET", path: "/skills/review/1/archive", status: 200 }];
    expect(stall[5]).toBe(1000);
    expect(stall[6]).toBe(5000);
    expect(transferObserved(stall, steady, archive)).toBe(false);
    expect(transferObserved(stall, stall, [])).toBe(false);
    expect(transferObserved(stall, stall.slice(0, 6), archive)).toBe(false);
    expect(transferObserved(stall, stall, archive)).toBe(true);
  });
  it("distinguishes modified, removed and new files and keeps contents private", () => {
    const prior = { "axm.json": { ".": "private" }, ".agents": { old: "private" } };
    expect(workspaceChanges(prior, prior)).toEqual([]);
    expect(
      workspaceChanges(prior, {
        "axm.json": { ".": "updated" },
        ".agents": { "skills/review": "private" },
      }),
    ).toEqual(["~ axm.json", "- .agents/old", "+ .agents/skills/review"]);
  });
});
