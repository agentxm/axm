/** Generate AXM's Effect HTTP clients from their committed OpenAPI snapshots. */
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Console from "effect/Console";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as ChildProcess from "effect/process/ChildProcess";
import { format, resolveConfig } from "prettier";
import { runVerificationCommand } from "./verification-process.js";

class ClientGenerationFailed extends Data.TaggedError("ClientGenerationFailed")<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

// openapigen emits the Registry's ISO timestamps as strings and drops response
// evidence on decode failures. Refuse to generate if the anchors have changed.
const adaptRegistryClient = Effect.fnUntraced(function* (source: string) {
  const typeAnchor = /^export type IsoDateTimeString = string;?$/m;
  const constAnchor = /^export const IsoDateTimeString = .*$/m;
  const importAnchor = /^import \* as Stream from "effect\/Stream";?$/m;
  if (!typeAnchor.test(source) || !constAnchor.test(source) || !importAnchor.test(source)) {
    return yield* new ClientGenerationFailed({
      message: "IsoDateTimeString anchors changed. Update the Registry timestamp mapping.",
    });
  }
  const mapped = source
    .replace(
      importAnchor,
      (line) =>
        `${line}\nimport { DateTimeUtcSchema } from "@agentxm/extension-model/unstable/date-time"`,
    )
    .replace(typeAnchor, "export type IsoDateTimeString = typeof DateTimeUtcSchema.Type")
    .replace(constAnchor, "export const IsoDateTimeString = DateTimeUtcSchema");
  if (/"?format"?\s*:\s*"date-time"/.test(mapped)) {
    return yield* new ClientGenerationFailed({
      message: "Unmapped date-time schema. Route it through IsoDateTimeString in the contract.",
    });
  }
  // Preserve response metadata for both ordinary and includeResponse calls.
  if (mapped.match(/f\(response\)/g)?.length !== 2) {
    return yield* new ClientGenerationFailed({
      message: "Generated response decoding anchors changed. Update the Registry mapping.",
    });
  }
  return `import { preserveRegistryResponse } from "../response-body.js";\n${mapped.replaceAll(
    "f(response)",
    "preserveRegistryResponse(f(response), response)",
  )}`;
});

// The CLI consumes only telemetry intake. The snapshot stays the whole published
// contract; generation selects the consumed operations and the schemas they reach.
const telemetryOperations: ReadonlySet<string> = new Set(["Events.ingest", "Errors.ingest"]);

const OpenApiDocument = Schema.Struct({
  paths: Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Unknown)),
  components: Schema.Struct({ schemas: Schema.Record(Schema.String, Schema.Unknown) }),
});
const OperationId = Schema.Struct({ operationId: Schema.String });
const decodeOperationId = Schema.decodeUnknownOption(OperationId);

const pointer = (...segments: ReadonlyArray<string>) =>
  segments.map((segment) => `/${segment.replaceAll("~", "~0").replaceAll("/", "~1")}`).join("");

const schemaRefs = (value: unknown): ReadonlyArray<string> => {
  if (Array.isArray(value)) return value.flatMap(schemaRefs);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) =>
    key === "$ref" && typeof child === "string" && child.startsWith("#/components/schemas/")
      ? [child.slice("#/components/schemas/".length)]
      : schemaRefs(child),
  );
};

/** A JSON patch that removes every unselected operation and every schema it alone reached. */
const selectOperations = Effect.fnUntraced(function* (text: string, selected: ReadonlySet<string>) {
  const document = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(OpenApiDocument))(text);
  const removals: Array<{ readonly op: "remove"; readonly path: string }> = [];
  const kept: Array<unknown> = [];
  const found = new Set<string>();
  for (const [route, item] of Object.entries(document.paths)) {
    const operations = Object.entries(item).flatMap(([method, operation]) =>
      Option.match(decodeOperationId(operation), {
        onNone: () => [],
        onSome: ({ operationId }) => [{ method, operation, operationId }],
      }),
    );
    const unselected = operations.filter(({ operationId }) => !selected.has(operationId));
    for (const { operation, operationId } of operations) {
      if (selected.has(operationId)) {
        found.add(operationId);
        kept.push(operation);
      }
    }
    const removed =
      unselected.length === operations.length
        ? [pointer("paths", route)]
        : unselected.map(({ method }) => pointer("paths", route, method));
    removals.push(...removed.map((path) => ({ op: "remove" as const, path })));
  }
  const missing = [...selected].filter((operationId) => !found.has(operationId));
  if (missing.length > 0) {
    return yield* new ClientGenerationFailed({
      message: `The contract no longer declares ${missing.join(", ")}.`,
    });
  }
  const reached = new Set<string>();
  const pending = kept.flatMap(schemaRefs);
  for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
    if (reached.has(name)) continue;
    reached.add(name);
    pending.push(...schemaRefs(document.components.schemas[name]));
  }
  for (const name of Object.keys(document.components.schemas)) {
    if (!reached.has(name)) {
      removals.push({ op: "remove", path: pointer("components", "schemas", name) });
    }
  }
  return JSON.stringify(removals);
});

const generate = Effect.gen(function* () {
  const client = process.argv[2];
  if (client !== "registry" && client !== "telemetry") {
    return yield* new ClientGenerationFailed({ message: "Expected registry or telemetry." });
  }
  const files = yield* FileSystem.FileSystem;
  const paths = yield* Path.Path;
  const registry = client === "registry";
  const project = registry ? "packages/supporting/registry-client" : "apps/cli";
  const root = paths.resolve(import.meta.dirname, "..", project);
  const spec = `specs/${client}-openapi.json`;
  const selection = registry
    ? []
    : [
        "--patch",
        yield* selectOperations(
          yield* files.readFileString(paths.join(root, spec)),
          telemetryOperations,
        ),
      ];
  const name = registry ? "RegistryClient" : "TelemetryClient";
  const target = `${registry ? "registry-client" : "cli"}:generate:${client}-client`;
  const output = paths.join(
    root,
    registry ? "src" : "src/telemetry",
    "__generated__",
    `${client}-client.ts`,
  );

  // Resolve the package's published binary without a platform-specific shell shim.
  const manifest = yield* paths.fromFileUrl(
    new URL(import.meta.resolve("@effect/openapi-generator/package.json")),
  );
  const { bin } = yield* Schema.decodeUnknownEffect(
    Schema.fromJsonString(Schema.Struct({ bin: Schema.Struct({ openapigen: Schema.String }) })),
  )(yield* files.readFileString(manifest));
  const generator = paths.resolve(paths.dirname(manifest), bin.openapigen);
  const command = ChildProcess.make(
    "node",
    [generator, "--spec", spec, "--name", name, ...selection],
    { cwd: root },
  );
  const { stdout, stderr } = yield* runVerificationCommand(command).pipe(
    Effect.timeout("30 seconds"),
  );
  if (stderr.trim().length > 0) {
    yield* Console.warn(`generate-${client}-client: OpenAPI generator warnings:\n${stderr.trim()}`);
  }
  if (stdout.trim().length === 0) {
    return yield* new ClientGenerationFailed({ message: "Generator output is empty." });
  }

  const header = `/**
 * @generated by ${target} (openapigen)
 * Source:     ${project}/${spec}${
   registry ? "" : `\n * Operations: ${[...telemetryOperations].join(", ")}`
 }
 * Regenerate: pnpm exec nx run ${target}
 * DO NOT EDIT - changes are overwritten on regeneration.
 */
// @effect-diagnostics anyUnknownInErrorContext:off — generated OpenAPI transport errors are translated by the ${client} adapter
/* eslint-disable */

`;
  const source = header + (registry ? yield* adaptRegistryClient(stdout) : stdout);
  const formatted = yield* Effect.tryPromise({
    try: async () => format(source, { ...(await resolveConfig(output)), filepath: output }),
    catch: (cause) =>
      new ClientGenerationFailed({ message: "Could not format generated client", cause }),
  });
  yield* files.makeDirectory(paths.dirname(output), { recursive: true });
  yield* files.writeFileString(output, formatted);
  yield* Console.log(`Generated: ${paths.relative(root, output)}`);
});

NodeRuntime.runMain(generate.pipe(Effect.provide(NodeServices.layer)));
