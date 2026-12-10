/** Authoring mode proofs compare generated package bytes with their independent source fixture. */
import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { fixtureFailure } from "./observability-contract.js";
import type { ObservabilityScenario } from "./observability-fixtures.js";

const packageFile = Schema.fromJsonString(
  Schema.Struct({
    implementations: Schema.Array(
      Schema.Struct({
        protocol: Schema.String,
        bindings: Schema.Array(
          Schema.Struct({
            event: Schema.String,
            matcher: Schema.optionalKey(Schema.String),
            handler: Schema.Struct({ runtime: Schema.String, entrypoint: Schema.String }),
          }),
        ),
      }),
    ),
  }),
);
export const hookAuthoringScenarios = (
  create: ObservabilityScenario,
  imported: ObservabilityScenario,
): ReadonlyArray<ObservabilityScenario> => [
  {
    ...create,
    id: "selection/hook-authoring",
    args: [
      ...create.args,
      "--owner",
      "@acme",
      "--runtime",
      "python",
      "--protocol",
      "claude-code",
      "--event",
      "PostToolUse",
      "--matcher",
      "Bash",
    ],
    verify: ({ fixture }) =>
      Effect.gen(function* () {
        const location = path.join(fixture.workspace, "hooks/bench-authored");
        const manifest = yield* Schema.decodeUnknownEffect(packageFile)(
          fs.readFileSync(path.join(location, "hook.json"), "utf8"),
        );
        const implementation = manifest.implementations[0];
        const binding = implementation?.bindings[0];
        if (
          implementation?.protocol !== "claude-code" ||
          binding?.event !== "PostToolUse" ||
          binding.matcher !== "Bash" ||
          binding.handler.runtime !== "python" ||
          !fs.statSync(path.join(location, binding.handler.entrypoint)).isFile()
        )
          return yield* fixtureFailure(
            "The generated package did not bind the selected runtime/event/matcher.",
          );
        return {
          assertions: [
            "The durable package and executable entrypoint match the requested protocol, runtime, event and matcher.",
          ],
        };
      }),
  },
  {
    ...imported,
    id: "selection/hook-import-resource",
    args: [...imported.args, "--file", "custom.json", "--resource", "data/auxiliary.txt"],
    prepare: (fixture) =>
      Effect.sync(() => {
        const root = path.join(fixture.workspace, "native");
        fs.renameSync(path.join(root, "hooks.json"), path.join(root, "custom.json"));
        fs.mkdirSync(path.join(root, "data"), { recursive: true });
        fs.writeFileSync(path.join(root, "data/auxiliary.txt"), "Independent hook input\n");
      }),
    verify: ({ fixture }) =>
      Effect.gen(function* () {
        const root = path.join(fixture.workspace, "hooks/imported");
        const manifest = yield* Schema.decodeUnknownEffect(
          Schema.fromJsonString(
            Schema.Struct({
              metadata: Schema.Struct({
                nativeImport: Schema.Struct({
                  protocol: Schema.Literal("claude-code"),
                  config: Schema.Literal("custom.json"),
                }),
              }),
            }),
          ),
        )(fs.readFileSync(path.join(root, "hook.json"), "utf8"));
        const retained = fs.readFileSync(path.join(root, "data/auxiliary.txt"));
        const source = fs.readFileSync(path.join(fixture.workspace, "native/data/auxiliary.txt"));
        if (
          !retained.equals(source) ||
          retained.toString() !== "Independent hook input\n" ||
          manifest.metadata.nativeImport.config !== "custom.json"
        )
          return yield* fixtureFailure(
            "The imported Hook's config or resource differs from its native source.",
          );
        return {
          assertions: [
            "The package records the nondefault native configuration filename and preserves independently supplied auxiliary bytes.",
          ],
        };
      }),
  },
];
