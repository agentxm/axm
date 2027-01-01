import { describe, expect, it } from "@effect/vitest";
import * as JsonSchema from "effect/JsonSchema";
import * as Schema from "effect/Schema";
import { SETTINGS_KEY_ORDER, SettingsSchema } from "@agentxm/workspace-kernel/workspace-state";
import { resolveProcessTelemetryOptions } from "../runtime.js";

const consent = [
  { label: "no controls", env: {}, mode: "all" },
  { label: "empty opt-outs", env: { DO_NOT_TRACK: "", DISABLE_TELEMETRY: "" }, mode: "all" },
  ...["1", "true"].map((value) => ({
    label: `AXM_TELEMETRY=${value}`,
    env: { AXM_TELEMETRY: value },
    mode: "all",
  })),
  { label: "errors only", env: { AXM_TELEMETRY: "errors" }, mode: "errors" },
  ...["0", "false", "", "sometimes", "TRUE", " errors "].map((value) => ({
    label: `AXM_TELEMETRY=${JSON.stringify(value)}`,
    env: { AXM_TELEMETRY: value },
    mode: "off",
  })),
  ...["1", "false", " "].flatMap((value) => [
    {
      label: `DO_NOT_TRACK=${JSON.stringify(value)} overrides all`,
      env: { DO_NOT_TRACK: value, AXM_TELEMETRY: "true" },
      mode: "off",
    },
    {
      label: `DISABLE_TELEMETRY=${JSON.stringify(value)} overrides errors`,
      env: { DISABLE_TELEMETRY: value, AXM_TELEMETRY: "errors" },
      mode: "off",
    },
  ]),
];

describe.each([
  { host: "local", CI: undefined },
  { host: "CI", CI: "true" },
])("Telemetry consent in $host runs", ({ CI }) => {
  it.each(consent)("$label selects $mode", ({ env, mode }) => {
    const options = resolveProcessTelemetryOptions({ CI, ...env });
    expect(options).toMatchObject({ mode, preview: false });
  });
});

it.each([
  { label: "default consent", env: { AXM_TELEMETRY_PREVIEW: "1" }, mode: "all", preview: true },
  {
    label: "limited consent",
    env: { AXM_TELEMETRY_PREVIEW: "true", AXM_TELEMETRY: "errors" },
    mode: "errors",
    preview: true,
  },
  {
    label: "an opt-out",
    env: { AXM_TELEMETRY_PREVIEW: "1", DO_NOT_TRACK: "1" },
    mode: "off",
    preview: true,
  },
  {
    label: "an unrecognized preview value",
    env: { AXM_TELEMETRY_PREVIEW: "TRUE" },
    mode: "all",
    preview: false,
  },
])("preview respects $label", ({ env, mode, preview }) => {
  expect(resolveProcessTelemetryOptions(env)).toMatchObject({ mode, preview });
});

it("committed workspace configuration carries no telemetry control", () => {
  expect(SETTINGS_KEY_ORDER.filter((key) => key.toLowerCase().includes("telemetry"))).toEqual([]);
  const document = JsonSchema.toDocumentDraft07(Schema.toJsonSchemaDocument(SettingsSchema));
  expect(JSON.stringify(document).toLowerCase()).not.toContain("telemetry");
});
