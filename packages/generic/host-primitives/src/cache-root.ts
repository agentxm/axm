/** Platform cache placement shared by all non-authoritative AXM caches. */

import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import { configuredUserHome, osHomeDirectory } from "./user-home.js";

const nonEmpty = (value: string | undefined): string | undefined =>
  value === undefined || value.length === 0 ? undefined : value;

/** Choose a cache path for the supplied host. A home override takes priority over native cache variables. */
export const resolveAxmCacheRootPure = (
  pathJoin: (...segments: ReadonlyArray<string>) => string,
  platform: string,
  homeDir: string,
  environment: {
    readonly axmUserHome?: string | undefined;
    readonly localAppData?: string | undefined;
    readonly xdgCacheHome?: string | undefined;
  },
): string => {
  const overriddenHome = nonEmpty(environment.axmUserHome);
  const home = overriddenHome ?? homeDir;

  if (platform === "darwin") return pathJoin(home, "Library", "Caches", "axm");

  if (platform === "win32") {
    const cacheHome =
      overriddenHome === undefined
        ? (nonEmpty(environment.localAppData) ?? pathJoin(home, "AppData", "Local"))
        : pathJoin(home, "AppData", "Local");
    return pathJoin(cacheHome, "axm", "cache");
  }

  const cacheHome =
    overriddenHome === undefined
      ? (nonEmpty(environment.xdgCacheHome) ?? pathJoin(home, ".cache"))
      : pathJoin(home, ".cache");
  return pathJoin(cacheHome, "axm");
};

const cacheEnvironmentConfig = Config.all({
  localAppData: Config.option(Config.String("LOCALAPPDATA")),
  xdgCacheHome: Config.option(Config.String("XDG_CACHE_HOME")),
});

/** Read host cache settings with the active provider, propagating configuration failures. */
export const resolveAxmCacheRoot = (): Effect.Effect<string, Config.ConfigError, Path.Path> =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const environment = yield* cacheEnvironmentConfig;
    return resolveAxmCacheRootPure(path.join, process.platform, yield* osHomeDirectory, {
      axmUserHome: Option.getOrUndefined(yield* configuredUserHome),
      localAppData: Option.getOrUndefined(environment.localAppData),
      xdgCacheHome: Option.getOrUndefined(environment.xdgCacheHome),
    });
  });
