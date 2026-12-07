# Contributing

Thanks for helping build the Afluem SDK for TypeScript and Node.js.

## Set up

```sh
mise install
just setup
just check
```

`mise install` pins Node, pnpm and the tools; `just --list` describes
every recipe. [AGENTS.md](../AGENTS.md) holds the rules of the code.

## Before you open a pull request

- For a new feature, open an issue first so the design can be agreed. The
  SDK follows the Afluem API contract: an operation enters it when
  `api/openapi.yaml` in the Afluem repository gives API keys access to it.
- One change per pull request, with tests that fail without it.
- Run `just check-ci`; CI runs the same recipe, plus the smoke tests on
  each supported Node.js version.
- Update the README in the same pull request when behavior changes.

## Pull request titles

Pull requests are squash-merged, so the title becomes the commit on `main`
and decides the next version:

- `feat: ...` raises the minor version, `fix: ...` and `perf: ...` the
  patch version, and `!` after the type marks a breaking change;
- `docs`, `build`, `ci`, `chore`, `refactor` and `test` release nothing.

## License of contributions

Contributions are accepted under Apache-2.0, as section 5 of the license
describes.

## Releases

release-please keeps a release pull request with the next version and its
changelog. It runs with a token of the release GitHub App
(`RELEASE_APP_CLIENT_ID` and `RELEASE_APP_PRIVATE_KEY` secrets). Merging it
tags the version and creates the GitHub release; `release.yml` then runs
`just check-ci` on the tag and publishes the package to npm with
provenance, using the `NPM_TOKEN` secret of the `release` environment.
Without that secret the job warns and skips the publish.
