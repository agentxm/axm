import { describe, expect, it } from "@effect/vitest";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import {
  isReleaseCacheStale,
  shouldSkipStartupCheck,
  type StartupCheckContext,
} from "./startup-check.js";

const now = DateTime.makeUnsafe("2026-09-12T12:00:00Z");
const context: StartupCheckContext = {
  isJsonOutput: false,
  noUpdateCheckEnv: false,
  isUpgradeCommand: false,
  isNonInteractive: false,
  isStderrTTY: true,
  isAgentSession: false,
};

describe("startup update policy", () => {
  it("keeps the sixty-minute freshness boundary with an explicit clock observation", () => {
    expect(isReleaseCacheStale(DateTime.subtractDuration(now, Duration.minutes(60)), now)).toBe(
      false,
    );
    expect(isReleaseCacheStale(DateTime.subtractDuration(now, Duration.minutes(61)), now)).toBe(
      true,
    );
  });

  it("suppresses declared contexts and preserves the existing agent-session exception", () => {
    expect(shouldSkipStartupCheck(context)).toBe(false);
    for (const overrides of [
      { isJsonOutput: true },
      { isUpgradeCommand: true },
      { isNonInteractive: true },
      { isStderrTTY: false },
    ])
      expect(shouldSkipStartupCheck({ ...context, ...overrides })).toBe(true);
    expect(
      shouldSkipStartupCheck({
        ...context,
        isNonInteractive: true,
        isStderrTTY: false,
        isAgentSession: true,
      }),
    ).toBe(false);
  });
});
