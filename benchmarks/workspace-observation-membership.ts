/** Compare explicit destinations with the same configured destinations on both selection paths. */
import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { fixtureFailure } from "./observability-contract.js";
import type { ObservabilityScenario } from "./observability-fixtures.js";

export const membershipScenarios = (base: ObservabilityScenario, family: string) => {
  const settings = Schema.decodeUnknownSync(
    Schema.fromJsonString(Schema.Struct({ agents: Schema.Array(Schema.String) })),
  )(fs.readFileSync(path.join(base.template.workspace, "axm.json"), "utf8"));
  if (!settings.agents.length || settings.agents.includes("gemini-cli"))
    throw fixtureFailure("The membership fixture needs an established, distinct agent set.");
  return ["implicit", "matching", "different"].map((choice): ObservabilityScenario => ({
    ...base,
    id: "membership/" + family + "/" + choice,
    args: [
      ...base.args,
      "--preview",
      ...(choice === "implicit"
        ? []
        : choice === "different"
          ? ["--agent", "gemini-cli"]
          : settings.agents.flatMap((agent) => ["--agent", agent])),
    ],
    ...(choice === "different" ? { expectedExitCode: 2 } : {}),
    verify: ({ stdout }) =>
      Effect.gen(function* () {
        const output = yield* Schema.decodeUnknownEffect(
          Schema.fromJsonString(
            Schema.Struct({ ok: Schema.Boolean, mode: Schema.optionalKey(Schema.String) }),
          ),
        )(stdout);
        if (
          choice === "different"
            ? output.ok || !stdout.includes("different configured agent set")
            : !output.ok || output.mode !== "preview"
        )
          return yield* fixtureFailure(
            "Destination membership did not result in the expected command decision.",
          );
        return {
          assertions: [
            choice === "different"
              ? "A conflicting configured destination set produced the public usage failure."
              : "The selected destinations produced an eligible preview.",
          ],
        };
      }),
  }));
};
