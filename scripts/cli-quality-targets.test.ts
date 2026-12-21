import * as fs from "node:fs";
import { expect, it } from "vitest";
import {
  qualityCases,
  qualityLimits as limit,
  scoreQuality,
  verifyProfile,
  type QualitySample,
} from "../benchmarks/cli-quality-targets.js";

it("binds the timing ceilings and width delta to the standing performance table", () => {
  const doc = fs.readFileSync(
    new URL("../specs/quality/performance/performance.quality-attribute.spec.md", import.meta.url),
    "utf8",
  );
  const cells = doc.split("### Workflow targets")[1]?.split("### Reference workload")[0];
  const budgets = Array.from(
    cells?.matchAll(/\| +([\d.]+) s +\| +([\d.]+) s +\|/g) ?? [],
    (match) => ({
      targetMs: Math.round(Number(match[1]) * 1000),
      ceilingMs: Math.round(Number(match[2]) * 1000),
    }),
  );
  expect(budgets).toEqual(Object.values(limit));
});

it("scores first output and usable input independently from the same setup trials", () => {
  const cases = qualityCases().filter((c) => c.scenario === "setup/prompt");
  const samples: QualitySample[] = [1, 2, 3].map((round) => ({
    key: "setup/prompt/local/50",
    round,
    status: "valid",
    ms: 1000,
    firstByteMs: 300,
  }));
  const report = scoreQuality(cases, samples, 3);
  expect(report.rows).toMatchObject([{ verdict: "pass", medianMs: 1000 }]);
  expect(report.firstOutput).toMatchObject({ verdict: "pass", medianMs: 300 });
  const late = samples.map((s) => ({ ...s, firstByteMs: 301 }));
  expect(scoreQuality(cases, late, 3).firstOutput?.verdict).toBe("miss");
  expect(
    scoreQuality(
      cases,
      samples.map((s) => ({ ...s, ms: 1001 })),
      3,
    ).rows[0]?.verdict,
  ).toBe("miss");
  expect(
    scoreQuality(cases, samples, 3, new Set(["setup/prompt/local/50"])).firstOutput?.verdict,
  ).toBe("incomplete");
});

it("reports missing rows, invalid outcomes, absolute and independent growth misses", () => {
  const cases = qualityCases();
  expect(new Set(cases.map((c) => c.key)).size).toBe(70);
  const samples: QualitySample[] = cases.flatMap((c) =>
    [1, 2, 3].map((round) => ({
      key: c.key,
      round,
      status: "valid",
      ms: c.ceilingMs - limit.growth.ceilingMs - 1,
    })),
  );
  for (const sample of samples) {
    if (sample.key === "install/skills/direct/50") sample.ms = limit.directChange.ceilingMs;
    if (sample.key === "show/mcps/local/50") sample.ms = limit.inspect.ceilingMs + 1;
    if (sample.key === "list/local/50") sample.status = "wrong-outcome";
  }
  const report = scoreQuality(
    cases,
    samples.filter((s) => s.key !== "setup/prompt/local/50"),
    3,
  );
  expect(report.growth).toHaveLength(28);
  expect(
    report.rows.filter((c) => c.pair === "install/skills/direct").map((c) => c.verdict),
  ).toEqual(["pass", "pass"]);
  expect(report.growth.find((c) => c.pair === "install/skills/direct")?.verdict).toBe("miss");
  expect(report.rows.find((c) => c.scenario === "show/mcps")?.verdict).toBe("miss");
  expect(report.rows.find((c) => c.scenario === "list")?.verdict).toBe("wrong-outcome");
  expect(report.rows.find((c) => c.scenario === "setup/prompt")?.verdict).toBe("incomplete");
});

it("rejects the baseline profile and a CLI configured to bypass the moderate proxy", () => {
  const status = {
    active: true,
    profile: "typical",
    proxy: { upstream: "[::1]:17990" },
    registryOrigin: "http://[::1]:18850",
  };
  expect(() => verifyProfile(status, status.registryOrigin, status.proxy.upstream)).not.toThrow();
  expect(() =>
    verifyProfile({ ...status, profile: "baseline" }, status.registryOrigin, status.proxy.upstream),
  ).toThrow();
  expect(() =>
    verifyProfile(status, "http://" + status.proxy.upstream, status.proxy.upstream),
  ).toThrow();
});
