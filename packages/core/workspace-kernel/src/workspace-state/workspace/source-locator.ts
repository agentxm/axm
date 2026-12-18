/**
 * The canonical spelling of a git, HTTP, or path source locator, so two
 * spellings of one source compare equal.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Option from "effect/Option";
import * as Result from "effect/Result";
import {
  parseInputPattern,
  parseExternalLocator,
} from "@agentxm/extension-model/unstable/sources/parser";
import { printSourceParams } from "@agentxm/extension-model/unstable/sources/printer";

/**
 * The canonical text of a source locator: the printed form of the source it
 * spells, so an authored clone URL, a forge shorthand, and a bare
 * `owner/repository` naming one repository agree. A locator that spells no
 * git, HTTP, or path source is kept as written.
 */
export const decodeSourceLocator = (locator: string) => {
  const parsed = parseInputPattern(locator);
  if (Option.isNone(parsed)) return Option.none();
  const { pattern } = parsed.value;
  switch (pattern.pattern) {
    case "registry-pattern-input":
    case "name-input":
    case "glob-input":
    case "workspace-pattern-input":
      return Option.none();
    default:
      return Result.getSuccess(parseExternalLocator(pattern));
  }
};

export const canonicalSourceLocator = (locator: string) =>
  Option.match(decodeSourceLocator(locator), { onNone: () => locator, onSome: printSourceParams });
