import { median } from "./mixed-workspace-process.js";

const limits = {
  firstOutput: { targetMs: 200, ceilingMs: 300 },
  prompt: { targetMs: 500, ceilingMs: 1000 },
  inspect: { targetMs: 500, ceilingMs: 1000 },
  directChange: { targetMs: 1000, ceilingMs: 1250 },
  moderateChange: { targetMs: 1500, ceilingMs: 2000 },
  syncPreview: { targetMs: 1000, ceilingMs: 2500 },
  updatePreview: { targetMs: 750, ceilingMs: 1000 },
  current: { targetMs: 1000, ceilingMs: 1250 },
  warmRestore: { targetMs: 3000, ceilingMs: 5000 },
  coldRestore: { targetMs: 5000, ceilingMs: 5000 },
  growth: { targetMs: 100, ceilingMs: 250 },
} as const;
export const qualityLimits = limits;
type Profile = "local" | "direct" | "moderate";
interface Budget {
  targetMs: number;
  ceilingMs: number;
}
export interface QualityCase extends Budget {
  key: string;
  scenario: string;
  profile: Profile;
  size: 25 | 50;
  pair?: string;
}

export function qualityCases(): QualityCase[] {
  const result: QualityCase[] = [];
  function add(
    scenario: string,
    profile: Profile,
    budget: Budget,
    size: 25 | 50 = 50,
    paired = false,
  ) {
    const pair = scenario + "/" + profile;
    result.push({
      key: pair + "/" + size,
      scenario,
      profile,
      size,
      ...budget,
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
  firstByteMs?: number;
  status: "valid" | "wrong-outcome" | "invalid-fixture";
  error?: string;
}

export function scoreQuality(
  cases: readonly QualityCase[],
  samples: readonly QualitySample[],
  rounds: number,
  extra: ReadonlySet<string> = new Set(),
) {
  function measure(c: QualityCase, metric: "ms" | "firstByteMs") {
    const expected = rounds + (extra.has(c.key) ? 2 : 0);
    const observations = samples.filter((s) => s.key === c.key);
    const times = observations.flatMap((s) => {
      const ms = s[metric];
      return s.status === "valid" && typeof ms === "number" && Number.isFinite(ms) && ms >= 0
        ? [ms]
        : [];
    });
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
  }
  const rows = cases.map((c) => measure(c, "ms"));
  const prompt = cases.find((c) => c.scenario === "setup/prompt");
  const firstOutput = prompt && measure({ ...prompt, ...limits.firstOutput }, "firstByteMs");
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
      ...limits.growth,
      gapMs: delta === null ? null : delta - limits.growth.ceilingMs,
      verdict: delta === null ? "incomplete" : delta > limits.growth.ceilingMs ? "miss" : "pass",
    };
  });
  return { rows, growth, firstOutput };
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
