import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import type { Handle } from "@agentxm/extension-model/unstable/extensions/handle";

/** Pending records carry an origin. Only an inert HTTP origin belongs in a shell command. */
export const loginCommand = (
  registryUrl: string,
  flags:
    | ""
    | "--device-code"
    | "--device-code --json"
    | "--device-code --restart --json"
    | "--device-code --wait-for-human 300 --json" = "",
): string => {
  if (
    !/^https?:\/\/[a-z0-9_.:-]+$/iu.test(registryUrl) &&
    !/^https?:\/\/\[[a-f0-9:]+\](?::[0-9]+)?$/iu.test(registryUrl)
  )
    return "axm login --help";
  const origin = registryUrl.includes("[") ? `'${registryUrl}'` : registryUrl;
  return `axm login --registry ${origin}${flags === "" ? "" : ` ${flags}`}`;
};

export const LoginResultSchema = Schema.Struct({
  status: Schema.Literal("logged-in"),
  registryHost: Schema.String,
  handle: Schema.optional(Schema.String),
  /** The signed-in account's email address, when the Registry has one. */
  email: Schema.optional(Schema.String),
});

export type LoginResult = typeof LoginResultSchema.Type;

/** Who a sign-in signed in as, read from the Registry once credentials are issued. */
export interface LoginIdentity {
  readonly handle: Handle;
  readonly email: string | null;
}

export const makeLoginResult = (
  registryUrl: string,
  identity: Option.Option<LoginIdentity>,
): LoginResult => {
  const registryHost = new URL(registryUrl).host;
  return Option.match(identity, {
    onNone: (): LoginResult => ({
      status: "logged-in",
      registryHost,
    }),
    onSome: ({ handle, email }): LoginResult => ({
      status: "logged-in",
      registryHost,
      handle,
      ...(email === null ? {} : { email }),
    }),
  });
};
