/**
 * Extension ref union assembler.
 *
 * Narrow a resolved reference by extension kind and read its manifest identity
 * without handling source-specific fields.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as Function from "effect/Function";
import type { ExtensionName } from "../common.js";
import type { SkillExtensionRef } from "./skill.js";
import type { McpServerExtensionRef } from "./mcp-server.js";
import type { SubagentExtensionRef } from "./subagent.js";
import type { RuleExtensionRef } from "./rule.js";
import type { HookExtensionRef } from "./hook.js";
import type { KnowledgeExtensionRef } from "./knowledge.js";
import type { PackRef } from "./pack.js";

/** @experimental */
export type ExtensionRef =
  | SkillExtensionRef
  | McpServerExtensionRef
  | SubagentExtensionRef
  | RuleExtensionRef
  | HookExtensionRef
  | KnowledgeExtensionRef
  | PackRef;

type RefOfType<T extends ExtensionRef["type"]> = Extract<ExtensionRef, { readonly type: T }>;

/**
 * Narrow a resolved reference by extension type. Use the curried form as a filter predicate
 * or in a pipeline. A different type returns false.
 *
 * @example
 * ```ts
 * import { pipe } from "effect/Function";
 * import { isExtensionRefOfType, type ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
 * declare const ref: ExtensionRef;
 * if (isExtensionRefOfType(ref, "skill")) ref.skill.name;
 * pipe(ref, isExtensionRefOfType("skill"));
 * ```
 */
export const isExtensionRefOfType: {
  <T extends ExtensionRef["type"]>(type: T): (self: ExtensionRef) => self is RefOfType<T>;
  <T extends ExtensionRef["type"]>(self: ExtensionRef, type: T): self is RefOfType<T>;
} = Function.dual(
  2,
  <T extends ExtensionRef["type"]>(self: ExtensionRef, type: T): self is RefOfType<T> =>
    self.type === type,
);

/**
 * Whether the source this ref was discovered in holds the package as a copy
 * it acquired from another publisher. Discovery decides this from where the
 * source keeps the package; a held package is installable by name and as a
 * Pack's member, but is not part of what the source offers.
 *
 * @example
 * ```ts
 * import { sourceHolds, type ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
 * declare const ref: ExtensionRef;
 * sourceHolds(ref);
 * ```
 *
 * @experimental
 */
export const sourceHolds = (ref: ExtensionRef): boolean =>
  (ref.refType === "local" || ref.refType === "git-hosted") && ref.heldBySource === true;

/**
 * The name an extension's own manifest gives it: the configured workspace
 * name it occupies. A Registry ref's `name` is the package the Registry
 * serves it under and may differ; Registry operations use that one.
 *
 * @example
 * ```ts
 * import { extensionRefName, type ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
 * declare const ref: ExtensionRef;
 * extensionRefName(ref);
 * ```
 *
 * @experimental
 */
export const extensionRefName = (ref: ExtensionRef): ExtensionName => {
  switch (ref.type) {
    case "skill":
      return ref.skill.name;
    case "mcp-server":
      return ref.server.name;
    case "pack":
      return ref.pack.name;
    case "subagent":
      return ref.subagent.name;
    case "rule":
      return ref.rule.name;
    case "hook":
      return ref.hook.name;
    case "knowledge":
      return ref.knowledge.name;
  }
};
