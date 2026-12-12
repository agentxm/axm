import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import { makeCliReferenceDocument, makeCliReferenceJsonSchema } from "../src/cli-reference.js";
import { rootCommand } from "../src/app.js";
import { runGeneration, writeGenerated } from "./generation.js";

const packageJson = Schema.fromJsonString(Schema.Struct({ version: Schema.NonEmptyString }));
const writeReference = (name: string, document: unknown) =>
  writeGenerated(
    `site-content/__generated__/cli-reference/${name}`,
    JSON.stringify(document),
    "json",
  );

runGeneration(
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const raw = yield* fs.readFileString(path.resolve(import.meta.dirname, "../package.json"));
    const { version } = yield* Schema.decodeUnknownEffect(packageJson)(raw);
    yield* writeReference("cli-reference.json", makeCliReferenceDocument(rootCommand, version));
    yield* writeReference("cli-reference.schema.json", makeCliReferenceJsonSchema());
  }),
);
