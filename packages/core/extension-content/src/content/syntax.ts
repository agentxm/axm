import { visit } from "jsonc-parser";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type { FrontmatterYaml } from "./frontmatter.js";

type Observe<A, E = never> = (
  text: string,
  parse: Effect.Effect<A, E>,
  source?: string,
) => Effect.Effect<A, E>;

/** Each grammar operates on the caller's selected text. Standalone content readers parse it directly. */
export const CurrentContentSyntax = Context.Reference<{
  readonly manifestJson: Observe<unknown, Schema.SchemaError>;
  readonly frontmatterYaml: Observe<FrontmatterYaml>;
}>("@agentxm/extension-content/CurrentContentSyntax", {
  defaultValue: () => ({
    manifestJson: (_text, parse) => parse,
    frontmatterYaml: (_text, parse) => parse,
  }),
});

const parseJson = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Unknown));
// Check decoded property names before JSON.parse can discard a conflicting registration.
const uniqueHookKeys = Schema.decodeUnknownEffect(
  Schema.String.check(
    Schema.makeFilter((text) => {
      const objects: Set<string>[] = [];
      let duplicate: string | undefined;
      visit(text, {
        onObjectBegin: () => {
          objects.push(new Set());
        },
        onObjectProperty: (name) => {
          const current = objects.at(-1);
          if (current?.has(name)) duplicate = name;
          current?.add(name);
        },
        onObjectEnd: () => {
          objects.pop();
        },
      });
      return duplicate === undefined || `Duplicate Hook property ${duplicate}.`;
    }),
  ),
);
type JsonParse = Effect.Effect<unknown, Schema.SchemaError>;

/**
 * Parse manifest JSON through the active syntax observer. Invalid JSON fails with a schema
 * error.
 *
 * @example
 * ```ts
 * import { readManifestJsonSyntax } from "@agentxm/extension-content"
 *
 * readManifestJsonSyntax('{"type":"skill"}', "skill.json")
 * ```
 */
export const readManifestJsonSyntax = (
  text: string,
  source?: string,
  measure?: (parse: JsonParse) => JsonParse,
) => {
  const parse = parseJson(text).pipe(
    Effect.tap((value) =>
      (typeof value === "object" && value !== null && "type" in value && value.type === "hook") ||
      source?.endsWith("hook.json") === true
        ? Effect.asVoid(uniqueHookKeys(text))
        : Effect.void,
    ),
  );
  return Effect.flatMap(CurrentContentSyntax, (syntax) =>
    syntax.manifestJson(text, measure === undefined ? parse : measure(parse), source),
  );
};
