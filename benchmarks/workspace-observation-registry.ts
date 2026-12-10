/** Explicit Registry selection retains the same logical result and physical readers as the configured default. */
import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { fixtureFailure } from "./observability-contract.js";
import type { ObservabilityScenario } from "./observability-fixtures.js";

export const registrySources = [
  "auth/login",
  "auth/logout",
  "auth/whoami",
  "auth/token-list",
  "auth/token-revoke",
  "typed/registry/archive",
  "typed/registry/unarchive",
  "typed/registry/deprecate",
  "typed/registry/undeprecate",
  "typed/registry/yank",
  "typed/registry/unyank",
  "installed/verify",
  "registry/1/view/cold/baseline",
] as const;
export const selectedRegistryId = (base: string) => "selection/registry/" + base;
export const explicitRegistryScenarios = (sources: ReadonlyMap<string, ObservabilityScenario>) =>
  registrySources.map((id) => {
    const base = sources.get(id);
    if (!base) throw fixtureFailure("Missing configured Registry source: " + id);
    const settings = Schema.decodeUnknownSync(
      Schema.fromJsonString(Schema.Struct({ defaultRegistry: Schema.String })),
    )(fs.readFileSync(path.join(base.template.workspace, "axm.json"), "utf8"));
    return {
      ...base,
      id: selectedRegistryId(id),
      args: [...base.args, "--registry", settings.defaultRegistry],
      verify: (context) =>
        Effect.gen(function* () {
          const source = base.verify === undefined ? undefined : yield* base.verify(context);
          yield* Schema.decodeUnknownEffect(
            Schema.fromJsonString(Schema.Struct({ ok: Schema.Literal(true) })),
          )(context.stdout);
          return {
            assertions: [
              ...(source?.assertions ?? []),
              "The named configured Registry completed the same operation with the fixture's origin and selection.",
            ],
          };
        }),
    } satisfies ObservabilityScenario;
  });
