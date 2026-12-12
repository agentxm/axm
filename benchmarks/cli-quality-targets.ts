import { median } from "./mixed-workspace-process.js";

const limits = {
  prompt: 500,
  inspect: 500,
  directChange: 900,
  moderateChange: 1500,
  syncPreview: 1000,
  updatePreview: 900,
  current: 1000,
  warmRestore: 2000,
  coldRestore: 2250,
  growth: 100,
} as const;
export const qualityLimits = limits;
type Profile = "local" | "direct" | "moderate";
export interface QualityCase {
  key: string;
  scenario: string;
  profile: Profile;
  size: 25 | 50;
  ceilingMs: number;
  pair?: string;
}

export function qualityCases(): QualityCase[] {
  const result: QualityCase[] = [];
  function add(
    scenario: string,
    profile: Profile,
    ceilingMs: number,
    size: 25 | 50 = 50,
    paired = false,
  ) {
    const pair = scenario + "/" + profile;
    result.push({
      key: pair + "/" + size,
      scenario,
      profile,
      size,
      ceilingMs,
      ...(paired ? { pair } : {}),
    });
  }
  add("setup/prompt", "local", limits.prompt);
  add("list", "local", limits.inspect);
  add("sync/preview", "local", limits.syncPreview);
  add("update/preview", "moderate", limits.updatePreview);
  add("update/current", "moderate", limits.current);
  add("sync/restore-warm", "direct", limits.warmRestore);
  add("sync/restore-cold", "direct", limits.coldRestore);
  for (const kind of ["skills", "subagents", "rules", "hooks", "mcps", "knowledge", "packs"]) {
    add("show/" + kind, "local", limits.inspect);
    for (const name of [
      "install/" + kind,
      kind === "skills" ? "update/targeted" : "update/targeted-" + kind,
    ]) {
      for (const size of [25, 50] as const) {
        add(name, "direct", limits.directChange, size, true);
        add(name, "moderate", limits.moderateChange, size, true);
      }
    }
  }
  return result;
}

export interface QualitySample {
  key: string;
  round: number;
  ms: number | null;
  status: "valid" | "wrong-outcome" | "invalid-fixture";
  error?: string;
}

export function scoreQuality(
  cases: readonly QualityCase[],
  samples: readonly QualitySample[],
  rounds: number,
  extra: ReadonlySet<string> = new Set(),
) {
  const rows = cases.map((c) => {
    const expected = rounds + (extra.has(c.key) ? 2 : 0);
    const observations = samples.filter((s) => s.key === c.key);
    const times = observations.flatMap((s) =>
      s.status === "valid" && s.ms !== null ? [s.ms] : [],
    );
    const value = times.length ? median(times) : null;
    const incomplete =
      observations.some(
        (s) => s.status === "invalid-fixture" || s.round < 1 || s.round > expected,
      ) ||
      new Set(observations.map((s) => s.round)).size !== expected ||
      observations.length !== expected ||
      times.length !== expected;
    const verdict = observations.some((s) => s.status === "wrong-outcome")
      ? "wrong-outcome"
      : incomplete || value === null
        ? "incomplete"
        : value > c.ceilingMs
          ? "miss"
          : "pass";
    return {
      ...c,
      n: times.length,
      medianMs: value,
      minMs: times.length ? Math.min(...times) : null,
      maxMs: times.length ? Math.max(...times) : null,
      gapMs: value === null ? null : value - c.ceilingMs,
      verdict,
    };
  });
  const growth = [...new Set(cases.flatMap((c) => (c.pair ? [c.pair] : [])))].map((pair) => {
    const widths = rows.filter((c) => c.pair === pair);
    const small = widths.find((c) => c.size === 25);
    const large = widths.find((c) => c.size === 50);
    const delta =
      small &&
      large &&
      [small, large].every((c) => c.verdict === "pass" || c.verdict === "miss") &&
      small.medianMs !== null &&
      large.medianMs !== null
        ? large.medianMs - small.medianMs
        : null;
    return {
      pair,
      deltaMs: delta,
      ceilingMs: limits.growth,
      gapMs: delta === null ? null : delta - limits.growth,
      verdict: delta === null ? "incomplete" : delta > limits.growth ? "miss" : "pass",
    };
  });
  return { rows, growth };
}

export function verifyProfile(
  status: {
    active: boolean;
    profile: string | null;
    registryOrigin: string | null;
    proxy: { upstream: string } | null;
  },
  configured: string | undefined,
  upstream: string,
  expectedProfile: "typical" | "baseline" = "typical",
) {
  if (
    !status.active ||
    status.profile !== expectedProfile ||
    status.registryOrigin !== configured ||
    status.proxy?.upstream !== upstream
  )
    throw new Error("Proxy profile, configured origin or upstream mismatch");
}
