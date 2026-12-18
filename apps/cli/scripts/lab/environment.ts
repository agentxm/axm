import * as path from "node:path";

/** Build both subject and seed environments from an allowlist. Resolve Bun before restricting PATH. */
export const fixtureEnvironment = (
  home: string,
  style: { ascii: boolean; plain: boolean },
  parent: NodeJS.ProcessEnv,
): Record<string, string | undefined> => {
  const temp = path.join(home, "tmp");
  const inherited = Object.fromEntries(
    [
      "TERM",
      "LANG",
      "LC_ALL",
      "LC_CTYPE",
      "COLORTERM",
      "COLORFGBG",
      "AXM_THEME",
      "AXM_NO_ANIMATION",
      "AXM_EMOJI",
      "SystemRoot",
    ].map((key) => [key, parent[key]]),
  );
  return {
    ...inherited,
    HOME: home,
    USERPROFILE: home,
    PATH: path.join(home, "bin"),
    AXM_USER_HOME: home,
    TMPDIR: temp,
    TMP: temp,
    TEMP: temp,
    XDG_CONFIG_HOME: path.join(home, ".config"),
    XDG_CACHE_HOME: path.join(home, ".cache"),
    SSH_CLIENT: "fixture",
    GIT_CONFIG_NOSYSTEM: "1",
    AXM_NO_UPDATE_CHECK: "1",
    AXM_TELEMETRY: "0",
    AXM_ASCII: style.ascii ? "1" : parent["AXM_ASCII"],
    NO_COLOR: style.plain ? "1" : parent["NO_COLOR"],
    FORCE_COLOR: style.plain ? undefined : parent["FORCE_COLOR"],
  };
};
