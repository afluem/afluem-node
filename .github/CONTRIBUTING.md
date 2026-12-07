# Contributing

## Setup

```sh
mise install
just setup
just check
```

`mise install` installs the pinned toolchain. `just --list` describes every recipe, and `just check-ci` runs what CI runs.

## Changes

- Open an issue first for a new feature. The SDK covers the operations that `api/openapi.yaml` in [afluem/afluem](https://github.com/afluem/afluem) gives API keys, and follows Afluem's [SDK conventions](https://github.com/afluem/afluem/blob/main/docs/sdk-conventions.md).
- One change per pull request, with a test that fails without it.
- `just check` exits 0 before you open the pull request.
- Update the README in the same pull request when public behavior changes.

## Commit style

Pull requests are squash-merged, so the title becomes the commit on `main` and decides the next release. Write it as a [Conventional Commit](https://www.conventionalcommits.org/en/v1.0.0/), such as `fix: keep retry-after on a 503`; `just title-check "<title>"` runs the CI check.

- `feat` raises the minor version, `fix` and `perf` the patch version.
- `!` after the type marks a breaking change, with a `BREAKING CHANGE:` footer that says how to migrate; before 1.0 it raises the minor version.
- `docs`, `build`, `ci`, `chore`, `refactor` and `test` release nothing.

release-please keeps the release pull request; merging it tags the version, and `.github/workflows/release.yml` publishes it.

Contributions are accepted under Apache-2.0, as section 5 of the license describes. Coding agents read [AGENTS.md](../AGENTS.md).
