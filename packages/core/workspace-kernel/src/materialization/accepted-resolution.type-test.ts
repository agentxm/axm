/** A portable skill can lack an owner. A hook always has one. */
import type * as Path from "effect/Path";
import type * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { HookExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/hook";
import type { SkillExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/skill";
import type { PackRef } from "@agentxm/extension-model/unstable/extensions/refs/pack";
import type { Handle } from "@agentxm/extension-model/unstable/extensions/handle";
import { acceptedResolutionFor } from "./index.js";

declare const path: Path.Path;
const workspace = { path, baseDir: "/workspace", materialization: Option.none() };
declare const skill: SkillExtensionRef;
declare const hook: HookExtensionRef;
declare const pack: PackRef;
const _skillEntry = acceptedResolutionFor({ ref: skill, ...workspace });
const _hookEntry = acceptedResolutionFor({ ref: hook, ...workspace });
// @ts-expect-error A Pack resolution also requires manifest identity and dependency evidence.
void acceptedResolutionFor({ ref: pack, ...workspace });

type SkillOwner = Option.Option.Value<
  Effect.Success<typeof _skillEntry>
>["entry"]["identity"]["owner"];
type HookOwner = Option.Option.Value<
  Effect.Success<typeof _hookEntry>
>["entry"]["identity"]["owner"];
type Equal<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Check<T extends true> = T;
export type LockOwnerContract = [
  Check<Equal<SkillOwner, Handle | undefined>>,
  Check<Equal<HookOwner, Handle>>,
];
