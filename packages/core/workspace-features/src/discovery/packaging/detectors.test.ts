import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import type { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { packageDetectors } from "./index.js";
import { detectIn, withPackagingContext } from "./test-support/context.js";

interface Manifest {
  readonly rule: string;
  readonly ecosystem: string;
  readonly file: string;
  readonly content: string;
  readonly expected: ReadonlyArray<typeof PackageUrlPartsSchema.Encoded>;
}

const spring = {
  type: "maven",
  namespace: "org.springframework",
  name: "spring-core",
  version: "6.1.0",
};
const newtonsoft = { type: "nuget", name: "newtonsoft.json", version: "13.0.3" };

const detectorFor = (ecosystem: string) => {
  const detector = packageDetectors.find(({ type }) => type === ecosystem);
  if (!detector) throw new Error(`No detector registered for ${ecosystem}`);
  return detector;
};

describe("declared package identities", () => {
  it.effect.each<Manifest>([
    {
      ecosystem: "cargo",
      file: "Cargo.toml",
      rule: "ranges in regular, dev and build dependencies stay versionless",
      content: `[package]
name = "my-project"
version = "0.1.0"

[dependencies]
serde = "1.0"

[dev-dependencies]
tokio-test = "0.4"

[build-dependencies]
cc = "1.0"`,
      expected: [
        { type: "cargo", name: "serde" },
        { type: "cargo", name: "tokio-test" },
        { type: "cargo", name: "cc" },
      ],
    },
    {
      ecosystem: "cargo",
      file: "Cargo.toml",
      rule: "an exact dependency drops only the equals sign",
      content: '[dependencies]\nserde = "=1.0.193"',
      expected: [{ type: "cargo", name: "serde", version: "1.0.193" }],
    },
    {
      ecosystem: "cargo",
      file: "Cargo.toml",
      rule: "a renamed dependency uses its registry identity and excludes path and Git sources",
      content: `[dependencies]
json = { package = "serde_json", version = "=1.0.140" }
local = { path = "../local", version = "1.0" }
fork = { git = "https://example.test/fork.git", version = "1.0" }`,
      expected: [{ type: "cargo", name: "serde_json", version: "1.0.140" }],
    },
    {
      ecosystem: "cocoapods",
      file: "Podfile",
      rule: "pessimistic constraints stay versionless",
      content: `platform :ios, '13.0'
target 'MyApp' do
  pod 'Alamofire', '~> 5.0'
  pod 'SwiftyJSON', '~> 5.0'
end`,
      expected: [
        { type: "cocoapods", name: "Alamofire" },
        { type: "cocoapods", name: "SwiftyJSON" },
      ],
    },
    {
      ecosystem: "cocoapods",
      file: "MyPod.podspec",
      rule: "only dependencies contribute packages",
      content: `Pod::Spec.new do |s|
  s.name = 'MyPod'
  s.version = '1.0.0'
  s.dependency 'Alamofire', '~> 5.0'
  s.dependency 'SwiftyJSON'
end`,
      expected: [
        { type: "cocoapods", name: "Alamofire" },
        { type: "cocoapods", name: "SwiftyJSON" },
      ],
    },
    {
      ecosystem: "cocoapods",
      file: "Podfile",
      rule: "a subspec retains the root pod and its subpath",
      content: "  pod 'ShareKit/Twitter'",
      expected: [{ type: "cocoapods", name: "ShareKit", subpath: "Twitter" }],
    },
    {
      ecosystem: "cocoapods",
      file: "Podfile",
      rule: "a nested subspec keeps its exact pin beside non-registry pods",
      content: `pod 'ShareKit/Social/Twitter', '1.2.3'
pod 'Local', :path => '../Local'
pod 'Fork', :git => 'https://example.test/Fork.git'`,
      expected: [
        { type: "cocoapods", name: "ShareKit", subpath: "Social/Twitter", version: "1.2.3" },
      ],
    },
    {
      ecosystem: "cocoapods",
      file: "Podfile",
      rule: "a pin supplies its version",
      content: "  pod 'Alamofire', '5.6.2'",
      expected: [{ type: "cocoapods", name: "Alamofire", version: "5.6.2" }],
    },
    {
      ecosystem: "composer",
      file: "composer.json",
      rule: "both dependency sections preserve vendors and omit ranges",
      content: JSON.stringify({
        require: { "laravel/framework": "^10.0" },
        "require-dev": { "phpunit/phpunit": "^10.0" },
      }),
      expected: [
        { type: "composer", namespace: "laravel", name: "framework" },
        { type: "composer", namespace: "phpunit", name: "phpunit" },
      ],
    },
    {
      ecosystem: "composer",
      file: "composer.json",
      rule: "a pin includes vendor and version",
      content: JSON.stringify({ require: { "guzzlehttp/guzzle": "7.5.0" } }),
      expected: [{ type: "composer", namespace: "guzzlehttp", name: "guzzle", version: "7.5.0" }],
    },
    {
      ecosystem: "conda",
      file: "environment.yml",
      rule: "a pin drops the build identifier",
      content: "dependencies:\n  - numpy=1.24.0=py311h54d7cd4_0",
      expected: [{ type: "conda", name: "numpy", version: "1.24.0" }],
    },
    {
      ecosystem: "conda",
      file: "environment.yml",
      rule: "a range stays versionless",
      content: "dependencies:\n  - numpy >=1.24",
      expected: [{ type: "conda", name: "numpy" }],
    },
    {
      ecosystem: "conda",
      file: "environment.yml",
      rule: "only pip entries use Python identities",
      content: "dependencies:\n  - numpy\n  - pip:\n    - requests==2.31.0",
      expected: [
        { type: "conda", name: "numpy" },
        { type: "pypi", name: "requests", version: "2.31.0" },
      ],
    },
    {
      ecosystem: "conda",
      file: "meta.yaml",
      rule: "host and run each contribute their own declarations",
      content: `package:
  name: mypackage
  version: 1.0.0
requirements:
  host:
    - python
    - numpy
  run:
    - python
    - pandas`,
      expected: [
        { type: "conda", name: "python" },
        { type: "conda", name: "numpy" },
        { type: "conda", name: "python" },
        { type: "conda", name: "pandas" },
      ],
    },
    {
      ecosystem: "docker",
      file: "Dockerfile",
      rule: "a base image keeps its organization and tag",
      content: "FROM library/nginx:1.25",
      expected: [{ type: "docker", namespace: "library", name: "nginx", version: "1.25" }],
    },
    {
      ecosystem: "docker",
      file: "docker-compose.yml",
      rule: "each service contributes its tagged image",
      content: `version: '3'
services:
  redis:
    image: redis:7
  db:
    image: postgres:15`,
      expected: [
        { type: "docker", name: "redis", version: "7" },
        { type: "docker", name: "postgres", version: "15" },
      ],
    },
    {
      ecosystem: "gem",
      file: "Gemfile",
      rule: "an exact gem keeps its version",
      content: "gem 'puma', '5.6.7'",
      expected: [{ type: "gem", name: "puma", version: "5.6.7" }],
    },
    {
      ecosystem: "gem",
      file: "test.gemspec",
      rule: "add_dependency preserves the name without a range",
      content: 'Gem::Specification.new do |spec|\n  spec.add_dependency "nokogiri", "~> 1.15"\nend',
      expected: [{ type: "gem", name: "nokogiri" }],
    },
    {
      ecosystem: "gem",
      file: "Gemfile",
      rule: "a path dependency has no registry identity",
      content: "gem 'my-lib', path: '../my-lib'",
      expected: [],
    },
    {
      ecosystem: "golang",
      file: "go.mod",
      rule: "a require block excludes indirect dependencies",
      content: `module example.com/myproject

go 1.21

require (
\tgithub.com/gin-gonic/gin v1.9.1
\tgolang.org/x/text v0.14.0 // indirect
)`,
      expected: [
        { type: "golang", namespace: "github.com/gin-gonic", name: "gin", version: "v1.9.1" },
      ],
    },
    {
      ecosystem: "golang",
      file: "go.mod",
      rule: "the major suffix leaves the module name and the full version survives",
      content: "module m\nrequire github.com/foo/bar/v2 v2.1.0",
      expected: [{ type: "golang", namespace: "github.com/foo", name: "bar", version: "v2.1.0" }],
    },
    {
      ecosystem: "hex",
      file: "mix.exs",
      rule: "a package tuple can pin a release",
      content: 'defp deps do\n  [{:jason, "1.4.1"}]\nend',
      expected: [{ type: "hex", name: "jason", version: "1.4.1" }],
    },
    {
      ecosystem: "hex",
      file: "mix.exs",
      rule: "a path tuple has no registry identity",
      content: 'defp deps do\n  [{:my_lib, path: "../my_lib"}]\nend',
      expected: [],
    },
    {
      ecosystem: "hex",
      file: "gleam.toml",
      rule: "only exact dependencies receive versions",
      content: `name = "my_project"
version = "1.0.0"
[dependencies]
gleam_stdlib = ">= 0.34.0 and < 2.0.0"
gleam_json = "1.0.0"`,
      expected: [
        { type: "hex", name: "gleam_stdlib" },
        { type: "hex", name: "gleam_json", version: "1.0.0" },
      ],
    },
    {
      ecosystem: "maven",
      file: "pom.xml",
      rule: "a property reference resolves to its declared version",
      content: `<project>
  <properties><spring.version>6.1.0</spring.version></properties>
  <dependencies>
    <dependency>
      <groupId>org.springframework</groupId>
      <artifactId>spring-core</artifactId>
      <version>\${spring.version}</version>
    </dependency>
  </dependencies>
</project>`,
      expected: [spring],
    },
    {
      ecosystem: "maven",
      file: "build.gradle",
      rule: "Groovy coordinates identify a module",
      content: "dependencies {\n    implementation 'org.springframework:spring-core:6.1.0'\n}",
      expected: [spring],
    },
    {
      ecosystem: "maven",
      file: "build.gradle.kts",
      rule: "Kotlin coordinates identify a module",
      content: 'dependencies {\n    implementation("org.jetbrains.kotlin:kotlin-stdlib:1.9.0")\n}',
      expected: [
        {
          type: "maven",
          namespace: "org.jetbrains.kotlin",
          name: "kotlin-stdlib",
          version: "1.9.0",
        },
      ],
    },
    {
      ecosystem: "maven",
      file: "gradle/libs.versions.toml",
      rule: "a catalog reference resolves against its versions table",
      content: `[versions]
spring = "6.1.0"

[libraries]
spring-core = { module = "org.springframework:spring-core", version.ref = "spring" }
`,
      expected: [spring],
    },
    {
      ecosystem: "maven",
      file: "deps.edn",
      rule: "a root Clojure dependency identifies a Maven module",
      content: '{:deps {ai.agentxm.examples/tinyflags {:mvn/version "0.1.0"}}}\n',
      expected: [
        { type: "maven", namespace: "ai.agentxm.examples", name: "tinyflags", version: "0.1.0" },
      ],
    },
    {
      ecosystem: "nuget",
      file: "MyApp.csproj",
      rule: "PackageReference normalizes the package ID",
      content: `<Project Sdk="Microsoft.NET.Sdk">
  <ItemGroup><PackageReference Include="Newtonsoft.Json" Version="13.0.3" /></ItemGroup>
</Project>`,
      expected: [newtonsoft],
    },
    {
      ecosystem: "nuget",
      file: "Directory.Packages.props",
      rule: "central PackageVersion normalizes the package ID",
      content:
        '<Project><ItemGroup><PackageVersion Include="Newtonsoft.Json" Version="13.0.3" /></ItemGroup></Project>',
      expected: [newtonsoft],
    },
    {
      ecosystem: "nuget",
      file: "packages.config",
      rule: "a legacy package normalizes the package ID",
      content: `<?xml version="1.0" encoding="utf-8"?>
<packages>
  <package id="Newtonsoft.Json" version="13.0.3" targetFramework="net48" />
</packages>`,
      expected: [newtonsoft],
    },
    {
      ecosystem: "pub",
      file: "pubspec.yaml",
      rule: "only exact versions survive across regular and dev dependencies",
      content: `name: my_app
version: 1.0.0

dependencies:
  http: 1.2.0
  provider: ^6.0.0

dev_dependencies:
  test: ^1.24.0`,
      expected: [
        { type: "pub", name: "http", version: "1.2.0" },
        { type: "pub", name: "provider" },
        { type: "pub", name: "test" },
      ],
    },
    {
      ecosystem: "pypi",
      file: "pyproject.toml",
      rule: "the project and its optional groups both contribute",
      content: `[project]
dependencies = ["django>=4.0", "requests"]

[project.optional-dependencies]
dev = ["pytest>=7.0", "black"]`,
      expected: ["django", "requests", "pytest", "black"].map((name) => ({ type: "pypi", name })),
    },
    {
      ecosystem: "pypi",
      file: "requirements.txt",
      rule: "only equality without a wildcard pins a version",
      content: "flask>=2.0\nrequests==2.31.0\nnumpy==1.24.*\n",
      expected: [
        { type: "pypi", name: "flask" },
        { type: "pypi", name: "requests", version: "2.31.0" },
        { type: "pypi", name: "numpy" },
      ],
    },
    {
      ecosystem: "pypi",
      file: "setup.cfg",
      rule: "indented install requirements keep their names",
      content: "[options]\ninstall_requires =\n    sqlalchemy>=2.0\n    alembic",
      expected: [
        { type: "pypi", name: "sqlalchemy" },
        { type: "pypi", name: "alembic" },
      ],
    },
    {
      ecosystem: "pypi",
      file: "Pipfile",
      rule: "ranges and wildcards stay versionless",
      content: '[packages]\ndjango = ">=4.0"\nrequests = "*"',
      expected: [
        { type: "pypi", name: "django" },
        { type: "pypi", name: "requests" },
      ],
    },
    {
      ecosystem: "pypi",
      file: "requirements.txt",
      rule: "underscores and case normalize to a lowercase dashed name",
      content: "Flask_RESTful\n",
      expected: [{ type: "pypi", name: "flask-restful" }],
    },
    {
      ecosystem: "swift",
      file: "Package.swift",
      rule: "each dependency keeps its own organization with or without a Git suffix",
      content: `let package = Package(
    name: "MyProject",
    dependencies: [
        .package(url: "https://github.com/Alamofire/Alamofire.git", from: "5.6.0"),
        .package(url: "https://github.com/apple/swift-argument-parser", from: "1.2.0"),
    ]
)`,
      expected: [
        { type: "swift", namespace: "github.com/Alamofire", name: "Alamofire" },
        { type: "swift", namespace: "github.com/apple", name: "swift-argument-parser" },
      ],
    },
    {
      ecosystem: "swift",
      file: "Package.swift",
      rule: "from keeps a single dependency versionless",
      content: `let package = Package(
    dependencies: [
        .package(url: "https://github.com/Alamofire/Alamofire.git", from: "5.6.0"),
    ]
)`,
      expected: [{ type: "swift", namespace: "github.com/Alamofire", name: "Alamofire" }],
    },
    {
      ecosystem: "swift",
      file: "Package.swift",
      rule: "exact supplies the version",
      content: `let package = Package(
    dependencies: [
        .package(url: "https://github.com/Alamofire/Alamofire.git", exact: "5.6.2"),
    ]
)`,
      expected: [
        { type: "swift", namespace: "github.com/Alamofire", name: "Alamofire", version: "5.6.2" },
      ],
    },
  ])("$ecosystem, $file, $rule", ({ ecosystem, file, content, expected }) =>
    withPackagingContext(
      Effect.gen(function* () {
        const observed = yield* detectIn(detectorFor(ecosystem), "/project");
        expect(observed.map(({ purl, type }) => ({ purl, type }))).toEqual(
          expected.map((purl) => ({ purl, type: purl.type })),
        );
        for (const entry of observed) {
          expect(entry.source).toBe(ecosystem === "pypi" ? file : `/project/${file}`);
        }
      }),
      { files: { [`/project/${file}`]: content } },
    ),
  );

  it.effect("pypi, requirements.txt, each dependency names the file that declared it", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const result = yield* detectIn(detectorFor("pypi"), "/project");
        expect(result).toEqual([
          { source: "requirements-dev.txt", type: "pypi", purl: { type: "pypi", name: "pytest" } },
          { source: "requirements.txt", type: "pypi", purl: { type: "pypi", name: "flask" } },
        ]);
      }),
      {
        files: {
          "/project/requirements.txt": "-r requirements-dev.txt\nflask>=2.0\n",
          "/project/requirements-dev.txt": "pytest>=7.0\n",
        },
      },
    ),
  );
});
