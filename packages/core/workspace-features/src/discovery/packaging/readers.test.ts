import { describe, expect, it, vi } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { strToU8, zipSync } from "fflate";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { packageReaders } from "./index.js";
import { withPackagingContext } from "./test-support/context.js";

interface Installation {
  readonly pkg: typeof PackageUrlPartsSchema.Encoded;
  readonly source: string;
  readonly files: Readonly<Record<string, string | Uint8Array>>;
  readonly env?: Readonly<Record<string, string>>;
  readonly expected: ReadonlyArray<{ readonly ref: string; readonly versionRange?: string }>;
}

const checkRecommendations = (installation: Installation) =>
  withPackagingContext(
    Effect.gen(function* () {
      const purl = Schema.decodeUnknownSync(PackageUrlPartsSchema)(installation.pkg);
      const reader = packageReaders.find(({ type }) => type === purl.type);
      if (!reader) throw new Error(`No reader registered for ${purl.type}`);
      const actual = yield* reader.read({ purl, type: purl.type, source: installation.source });
      expect(actual).toEqual(Option.some(installation.expected));
    }),
    installation,
  );

const metadata = (ref: string, versionRange: string) =>
  JSON.stringify({ agentExtensions: [{ ref, versionRange }] });

const site = "/env/lib/python3.11/site-packages";

const conda: Installation = {
  pkg: { type: "conda", name: "numpy" },
  source: "/project/environment.yml",
  env: { CONDA_PREFIX: "/env" },
  files: {
    "/env/share/agent-extensions/numpy/agent-extensions.json": metadata(
      "@numpy/skills/numpy",
      "^1.0.0",
    ),
  },
  expected: [{ ref: "@numpy/skills/numpy", versionRange: "^1.0.0" }],
};

const nuget: Installation = {
  pkg: { type: "nuget", name: "newtonsoft.json", version: "13.0.3" },
  source: "/project/MyApp.csproj",
  env: { NUGET_PACKAGES: "/nuget" },
  files: {
    "/nuget/newtonsoft.json/13.0.3/agent-extensions.json": metadata(
      "@newtonsoft/skills/json",
      "^1.0.0",
    ),
  },
  expected: [{ ref: "@newtonsoft/skills/json", versionRange: "^1.0.0" }],
};

describe("recommendations from installed packages", () => {
  it.effect.each<Installation & { readonly rule: string }>([
    {
      rule: "Cargo reads every entry in the normalized registry manifest",
      pkg: { type: "cargo", name: "serde", version: "1.0.193" },
      source: "/project/Cargo.toml",
      env: { CARGO_HOME: "/cargo" },
      files: {
        "/cargo/registry/src/index.crates.io-mock/serde-1.0.193/Cargo.toml": `[package]
name = "serde"
version = "1.0.193"

[[package.metadata.agentExtensions]]
ref = "@serde/skills/serde"
versionRange = "^1.0.0"

[[package.metadata.agentExtensions]]
ref = "@serde/packs/serde"`,
      },
      expected: [
        { ref: "@serde/skills/serde", versionRange: "^1.0.0" },
        { ref: "@serde/packs/serde" },
      ],
    },
    {
      rule: "CocoaPods looks in the named pod beside the Podfile",
      pkg: { type: "cocoapods", name: "Alamofire" },
      source: "/project/Podfile",
      files: {
        "/project/Podfile": "# empty",
        "/project/Pods/Alamofire/agent-extensions.json": metadata(
          "@alamofire/skills/alamofire",
          "^5.0.0",
        ),
      },
      expected: [{ ref: "@alamofire/skills/alamofire", versionRange: "^5.0.0" }],
    },
    {
      rule: "Composer reads extra from the vendored package",
      pkg: { type: "composer", namespace: "laravel", name: "framework" },
      source: "/project/composer.json",
      files: {
        "/project/composer.json": "{}",
        "/project/vendor/laravel/framework/composer.json": JSON.stringify({
          name: "laravel/framework",
          extra: {
            agentExtensions: [{ ref: "@laravel/skills/framework", versionRange: "^1.0.0" }],
          },
        }),
      },
      expected: [{ ref: "@laravel/skills/framework", versionRange: "^1.0.0" }],
    },
    { rule: "Conda reads active environment metadata", ...conda },
    {
      rule: "Conda prefers the active environment to cached metadata",
      ...conda,
      files: {
        ...conda.files,
        "/env/pkgs/numpy-1.0.0-py311_0/info/about.json": JSON.stringify({
          extra: { agentExtensions: [{ ref: "@numpy/skills/stale" }] },
        }),
      },
    },
    {
      rule: "Conda falls back to about.json for a hyphenated package",
      pkg: { type: "conda", name: "scikit-learn" },
      source: "/project/environment.yml",
      env: { CONDA_PREFIX: "/env" },
      files: {
        "/env/pkgs/scikit-learn-1.0.0-py311_0/info/about.json": JSON.stringify({
          extra: { agentExtensions: [{ ref: "@sklearn/skills/sklearn", versionRange: "^1.0.0" }] },
        }),
      },
      expected: [{ ref: "@sklearn/skills/sklearn", versionRange: "^1.0.0" }],
    },
    {
      rule: "Docker decodes the recommendation annotation for the image tag",
      pkg: { type: "docker", name: "nginx", version: "alpine" },
      source: "/project/Dockerfile",
      files: {
        "/project/Dockerfile": "FROM scratch",
        "/project/.axm-docker-annotations/nginx_alpine.json": JSON.stringify({
          "org.agentextensions.recommendations": JSON.stringify([
            { ref: "@nginx/skills/nginx", versionRange: "^1.0.0" },
          ]),
        }),
      },
      expected: [{ ref: "@nginx/skills/nginx", versionRange: "^1.0.0" }],
    },
    {
      rule: "RubyGems decodes escaped JSON in the installed gemspec",
      pkg: { type: "gem", name: "rails", version: "7.1.0" },
      source: "/project/Gemfile",
      env: { GEM_HOME: "/gems" },
      files: {
        "/gems/specifications/rails-7.1.0.gemspec": String.raw`Gem::Specification.new do |s|
  s.name = "rails"
  s.version = "7.1.0"
  s.metadata = {
    "agent_extensions" => "[{\"ref\":\"@rails/skills/rails\",\"versionRange\":\"^1.0.0\"}]"
  }
end`,
      },
      expected: [{ ref: "@rails/skills/rails", versionRange: "^1.0.0" }],
    },
    {
      rule: "Go reads the versioned module under GOPATH",
      pkg: { type: "golang", namespace: "github.com/gorilla", name: "mux", version: "v1.8.1" },
      source: "/project/go.mod",
      env: { GOPATH: "/go" },
      files: {
        "/go/pkg/mod/github.com/gorilla/mux@v1.8.1/agent-extensions.json": metadata(
          "@gorilla/skills/mux",
          "^1.0.0",
        ),
      },
      expected: [{ ref: "@gorilla/skills/mux", versionRange: "^1.0.0" }],
    },
    {
      rule: "Hex reads the dependency's agent-extensions.json",
      pkg: { type: "hex", name: "phoenix" },
      source: "/project/mix.exs",
      files: {
        "/project/mix.exs": "# mix.exs",
        "/project/deps/phoenix/agent-extensions.json": metadata(
          "@phoenixframework/skills/phoenix",
          "^1.0.0",
        ),
      },
      expected: [{ ref: "@phoenixframework/skills/phoenix", versionRange: "^1.0.0" }],
    },
    {
      rule: "Hex falls back to the extra field in hex_metadata.config",
      pkg: { type: "hex", name: "jason" },
      source: "/project/mix.exs",
      files: {
        "/project/mix.exs": "# mix.exs",
        "/project/deps/jason/hex_metadata.config": String.raw`{<<"name">>,<<"jason">>}.
{<<"extra">>, [{<<"agentExtensions">>, <<"[{\"ref\":\"@hex/skills/jason\",\"versionRange\":\"^1.0.0\"}]">>}]}.`,
      },
      expected: [{ ref: "@hex/skills/jason", versionRange: "^1.0.0" }],
    },
    { rule: "NuGet respects NUGET_PACKAGES", ...nuget },
    {
      rule: "NuGet selects the pinned version among older and newer versions",
      ...nuget,
      files: {
        ...nuget.files,
        "/nuget/newtonsoft.json/13.0.2/agent-extensions.json": metadata(
          "@newtonsoft/skills/old",
          "^0.1.0",
        ),
        "/nuget/newtonsoft.json/13.0.4/agent-extensions.json": metadata(
          "@newtonsoft/skills/new",
          "^2.0.0",
        ),
      },
    },
    {
      rule: "Pub resolves the absolute file URI emitted by dart pub get",
      pkg: { type: "pub", name: "riverpod" },
      source: "/project/pubspec.yaml",
      files: {
        "/project/pubspec.yaml": "name: my_app",
        "/project/.dart_tool/package_config.json": JSON.stringify({
          configVersion: 2,
          packages: [{ name: "riverpod", rootUri: "file:///cache/hosted/pub.dev/riverpod-2.0.0" }],
        }),
        "/cache/hosted/pub.dev/riverpod-2.0.0/pubspec.yaml": `name: riverpod
version: 2.0.0

agentExtensions:
  - { ref: "@riverpod/skills/riverpod", versionRange: "^2.0.0" }`,
      },
      expected: [{ ref: "@riverpod/skills/riverpod", versionRange: "^2.0.0" }],
    },
    {
      rule: "Python normalizes the dist-info name and follows the module entry point",
      pkg: { type: "pypi", name: "flask-restful" },
      source: "requirements.txt",
      env: { VIRTUAL_ENV: "/env" },
      files: {
        [`${site}/Flask_RESTful-0.3.10.dist-info/entry_points.txt`]:
          "[agentExtensions]\nmetadata = flask_restful:agent-extensions.json\n",
        [`${site}/Flask_RESTful-0.3.10.dist-info/RECORD`]:
          "flask_restful/agent-extensions.json,sha256=abc,123\n",
        [`${site}/flask_restful/agent-extensions.json`]: metadata(
          "@acme/skills/flask-rest",
          "^1.0.0",
        ),
      },
      expected: [{ ref: "@acme/skills/flask-rest", versionRange: "^1.0.0" }],
    },
    {
      rule: "Swift uses the named checkout next to Package.swift",
      pkg: { type: "swift", namespace: "github.com/apple", name: "swift-nio" },
      source: "/project/Package.swift",
      files: {
        "/project/Package.swift": "// Package.swift",
        "/project/.build/checkouts/swift-nio/agent-extensions.json": metadata(
          "@apple/skills/swift-nio",
          "^2.0.0",
        ),
      },
      expected: [{ ref: "@apple/skills/swift-nio", versionRange: "^2.0.0" }],
    },
  ])("$rule", checkRecommendations);

  it.effect.each([
    { layout: "alone", otherEntry: false },
    { layout: "beside an unrelated root file", otherEntry: true },
  ])("Maven reads the stored META-INF entry $layout", ({ otherEntry }, { onTestFinished }) => {
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });
    vi.stubEnv("HOME", "/home/developer");
    return checkRecommendations({
      pkg: { type: "maven", namespace: "com.google.guava", name: "guava", version: "32.1.0-jre" },
      source: "/project/pom.xml",
      files: {
        "/project/pom.xml": "<project/>",
        "/home/developer/.m2/repository/com/google/guava/guava/32.1.0-jre/guava-32.1.0-jre.jar":
          zipSync(
            {
              ...(otherEntry
                ? {
                    "agent-extensions.json": strToU8(
                      metadata("@google/skills/wrong-entry", "^0.1.0"),
                    ),
                  }
                : {}),
              "META-INF/agent-extensions.json": strToU8(metadata("@google/skills/guava", "^1.0.0")),
            },
            { level: 0, mtime: new Date(2000, 0, 1) },
          ),
      },
      expected: [{ ref: "@google/skills/guava", versionRange: "^1.0.0" }],
    });
  });
});
