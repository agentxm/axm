import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import * as SchemaIssue from "effect/SchemaIssue";
import * as SchemaTransformation from "effect/SchemaTransformation";
import {
  ExtensionNameSchema,
  ExtensionTypePluralSchema,
  splitExtensionReference,
} from "./common.js";
import { HandleSchema } from "./handle.js";
import { VersionRangeSchema } from "../version-constraints/version-constraints.js";

const invalidRegistrySourcePattern = (input: string) =>
  `Expected registry source pattern in @handle, @handle/<plural-type>, or @handle/<plural-type>/<name>@<constraint> form, got: ${input}`;

const invalidRegistrySourceRef = (input: string) =>
  `Expected registry source ref in @handle/<plural-type>/<name>@<constraint> form, got: ${input}`;

export const RegistrySourcePatternPartsSchema = Schema.Struct({
  owner: HandleSchema,
  type: Schema.optional(ExtensionTypePluralSchema),
  name: Schema.optional(ExtensionNameSchema),
  versionRange: Schema.optional(VersionRangeSchema),
})
  .pipe(
    Schema.check(
      Schema.makeFilter((value) => {
        if (value.type === undefined) {
          return value.name === undefined && value.versionRange === undefined
            ? undefined
            : "Registry source pattern cannot include name or versionRange without type";
        }

        if (value.name === undefined) {
          return value.versionRange === undefined
            ? undefined
            : "Registry source pattern cannot include versionRange without name";
        }

        return undefined;
      }),
    ),
  )
  .annotate({
    identifier: "RegistrySourcePatternParts",
    title: "Registry Source Pattern",
    description:
      "Structured registry source pattern: @handle, @handle/<type>, or @handle/<type>/<name>@<constraint>.",
  });

export type RegistrySourcePatternParts = Schema.Schema.Type<
  typeof RegistrySourcePatternPartsSchema
>;

/**
 * A Registry locator with the configured source it names, when it names one.
 * An unqualified `@owner/...` locator names no source here: which configured
 * Registry it binds to is a workspace decision, made beside the settings that
 * hold the effective default Registry.
 */
export type SourceQualifiedRegistrySourcePatternParts = RegistrySourcePatternParts & {
  readonly sourceName: Option.Option<string>;
};

export const RegistrySourceRefPartsSchema = Schema.Struct({
  owner: HandleSchema,
  type: ExtensionTypePluralSchema,
  name: ExtensionNameSchema,
  versionRange: Schema.optional(VersionRangeSchema),
}).annotate({
  identifier: "RegistrySourceRefParts",
  title: "Registry Source Ref",
  description:
    "Structured registry source ref: @handle/<type>/<name> with optional version constraint.",
});

export type RegistrySourceRefParts = Schema.Schema.Type<typeof RegistrySourceRefPartsSchema>;

const decodeRegistrySourcePatternParts = Schema.decodeUnknownResult(
  RegistrySourcePatternPartsSchema,
);
const decodeRegistrySourceRefParts = Schema.decodeUnknownResult(RegistrySourceRefPartsSchema);

/**
 * Parse an unqualified Registry pattern from an owner through a complete reference. Return
 * undefined for invalid segments.
 *
 * @example
 * ```ts
 * import { parseRegistrySourcePatternParts } from "@agentxm/extension-model/unstable/extensions/registry-source";
 * parseRegistrySourcePatternParts("@acme/skills");
 * ```
 */
export const parseRegistrySourcePatternParts = (
  input: string,
): RegistrySourcePatternParts | undefined => {
  if (!input.startsWith("@")) {
    return undefined;
  }

  const { name: reference, constraint } = splitExtensionReference(input);
  const segments = reference.split("/");
  if (segments.length < 1 || segments.length > 3) {
    return undefined;
  }

  const owner = segments[0];
  if (owner === undefined) {
    return undefined;
  }

  let candidate:
    | {
        readonly owner: string;
        readonly type?: string | undefined;
        readonly name?: string | undefined;
        readonly versionRange?: string | undefined;
      }
    | undefined;

  if (segments.length === 1) {
    candidate = { owner };
  } else if (segments.length === 2) {
    const type = segments[1];
    if (type !== undefined) {
      candidate = { owner, type };
    }
  } else {
    const type = segments[1];
    const name = segments[2];
    if (type !== undefined && name !== undefined) {
      candidate = { owner, type, name, versionRange: constraint };
    }
  }

  if (candidate === undefined) {
    return undefined;
  }

  const result = decodeRegistrySourcePatternParts(candidate);
  return Result.isSuccess(result) ? result.success : undefined;
};

/**
 * Parse a Registry locator, keeping the configured source name it spells
 * (`<source>:@owner/...`) and leaving an unqualified locator unbound.
 * Invalid locators return undefined.
 *
 * @example
 * ```ts
 * import { parseSourceQualifiedRegistrySourcePatternParts } from "@agentxm/extension-model/unstable/extensions/registry-source";
 * parseSourceQualifiedRegistrySourcePatternParts("internal:@acme/skills/review");
 * ```
 */
export const parseSourceQualifiedRegistrySourcePatternParts = (
  input: string,
): SourceQualifiedRegistrySourcePatternParts | undefined => {
  const unqualified = parseRegistrySourcePatternParts(input);
  if (unqualified !== undefined) {
    return { ...unqualified, sourceName: Option.none() };
  }

  const separator = input.indexOf(":");
  if (separator <= 0) return undefined;
  const sourceName = input.slice(0, separator);
  const qualified = parseRegistrySourcePatternParts(input.slice(separator + 1));
  return qualified === undefined
    ? undefined
    : { ...qualified, sourceName: Option.some(sourceName) };
};

/**
 * Read a full Registry reference, discarding any configured source name. Invalid or partial
 * references return undefined.
 *
 * @example
 * ```ts
 * import { parseRegistrySourceRef } from "@agentxm/extension-model/unstable/extensions/registry-source";
 * parseRegistrySourceRef("@acme/skills/review@^1.0.0");
 * ```
 */
export const parseRegistrySourceRef = (input: string): RegistrySourceRefParts | undefined => {
  const parsed = parseSourceQualifiedRegistrySourcePatternParts(input);
  if (parsed?.type === undefined || parsed.name === undefined) {
    return undefined;
  }

  const { sourceName: _sourceName, ...parts } = parsed;
  const result = decodeRegistrySourceRefParts(parts);
  return Result.isSuccess(result) ? result.success : undefined;
};

/**
 * Print a validated Registry pattern without a source prefix. Omitted segments stay absent.
 *
 * @example
 * ```ts
 * import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions";
 * import { formatRegistrySourcePatternParts } from "@agentxm/extension-model/unstable/extensions/registry-source";
 * formatRegistrySourcePatternParts({ owner: decodeHandleSync("@acme"), type: "skills" });
 * ```
 */
export const formatRegistrySourcePatternParts = (value: RegistrySourcePatternParts): string => {
  let output: string = value.owner;

  if (value.type !== undefined) {
    output += `/${value.type}`;
  }

  if (value.name !== undefined) {
    output += `/${value.name}`;
  }

  if (value.versionRange !== undefined) {
    output += `@${value.versionRange}`;
  }

  return output;
};

/**
 * Print a validated, complete Registry reference with its optional version range. The result
 * has no configured source prefix.
 *
 * @example
 * ```ts
 * import { formatRegistrySourceRef, parseRegistrySourceRef } from "@agentxm/extension-model/unstable/extensions/registry-source";
 * const ref = parseRegistrySourceRef("@acme/skills/review");
 * if (ref !== undefined) formatRegistrySourceRef(ref);
 * ```
 */
export const formatRegistrySourceRef = (value: RegistrySourceRefParts): string =>
  formatRegistrySourcePatternParts(value);

export const RegistrySourcePatternSchema = Schema.String.pipe(
  Schema.decodeTo(
    Schema.toType(RegistrySourcePatternPartsSchema),
    SchemaTransformation.transformEffect({
      decode: (input: string) => {
        const parsed = parseRegistrySourcePatternParts(input);
        return parsed === undefined
          ? Effect.fail(
              new SchemaIssue.Forbidden({ message: invalidRegistrySourcePattern(input) }, input),
            )
          : Effect.succeed(parsed);
      },
      encode: (value) => Effect.succeed(formatRegistrySourcePatternParts(value)),
    }),
  ),
);

export const RegistrySourceRefSchema = Schema.String.pipe(
  Schema.decodeTo(
    Schema.toType(RegistrySourceRefPartsSchema),
    SchemaTransformation.transformEffect({
      decode: (input: string) => {
        const parsed = parseRegistrySourceRef(input);
        return parsed === undefined
          ? Effect.fail(
              new SchemaIssue.Forbidden({ message: invalidRegistrySourceRef(input) }, input),
            )
          : Effect.succeed(parsed);
      },
      encode: (value) => Effect.succeed(formatRegistrySourceRef(value)),
    }),
  ),
);
