# @monozx/dsh-compat-matrix

Real-DSH compatibility testing for the workspace's DSH enhancement packages.
The package is published publicly on npm as `@monozx/dsh-compat-matrix`; its
`dsh-compat-matrix` and `dsh-compat-publish` binaries are built from `src/`
into the published `lib/` directory. Run the binaries from the root of a
workspace that follows this repository's `packages/<name>/support.json`
layout; the matrix discovers packages relative to the current working
directory.

The package owns:

- resolving each package's `support.json` into concrete DSH and companion-plugin
  versions;
- packing the current package and its local workspace dependency closure, then
  booting exact versioned DSH Web clients in isolated temporary `DSH_HOME`
  directories;
- a deterministic local OpenAI-compatible mock model for package scenarios;
- Playwright-driven scenario execution, screenshots and reports;
- publishing the summary image to the public `ci-artifacts` branch and updating
  one PR comment.

The package test suite includes a coverage gate over each runtime package's
generated compat features, so a declared feature without a `tests/dsh` scenario
fails the normal test run.

```sh
# From the repository root, run the PR-profile targets for one package
pnpm run test:dsh-compat -- --package @monozx/dsh-sidechat-enhancements

# Runner unit tests
pnpm --filter @monozx/dsh-compat-matrix test
```

Package scenarios live under each enhancement package's `tests/dsh/` directory
as `*.spec.mjs` files. `support.json` is the version policy; an optional
`tests/dsh/targets.json` (`{"negative": ["0.4.0-alpha.1"]}`) supplies
intentionally unsupported targets for the `negative` profile. Scenarios with
`scope: 'unsupported'` run only on those targets. See
[docs/compatibility-testing.md](../../docs/compatibility-testing.md) for the
scenario contract, support-policy resolution, CI schedule and safe PR evidence
publishing flow.
