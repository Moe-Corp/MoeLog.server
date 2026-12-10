# Releasing

Versions and the changelog are managed by [release-please](https://github.com/googleapis/release-please),
with the same configuration as [MoeLog.js](https://github.com/Moe-Corp/MoeLog.js/blob/main/RELEASING.md).
Nobody bumps a version by hand.

## Versioning policy

| Version | Meaning | Image tags |
|---|---|---|
| `0.X.0` | One roadmap milestone. Stable only when every issue in the milestone is closed and its exit criterion holds | `0.X.0`, `0.X`, `latest` |
| `0.X.Y` | Bug fixes only | `0.X.Y`, `0.X`, `latest` |
| `0.X.Y-alpha.N` | Experimental: what `main` ships while a milestone is open | `0.X.Y-alpha.N` only |

**The server shares `MAJOR.MINOR` with MoeLog.js**: a server `0.3.x` accepts what an SDK `0.3.x`
sends (MLWP compatibility). Patch versions are independent.

The API and the dashboard always share one version.

## How a release happens

1. Pull requests are merged into `main` with [Conventional Commits](https://www.conventionalcommits.org)
   titles.
2. On every push to `main`, release-please opens or updates a pull request titled
   `chore: release <version>`. It bumps the version everywhere and writes `CHANGELOG.md`.
3. Merging that pull request tags `v<version>`, creates the GitHub release and publishes both
   images to GHCR.

The release pull request can stay open for as long as you like; it keeps updating itself.

The commit types and the version bump each one causes are the same as in MoeLog.js: see
[What each commit type does](https://github.com/Moe-Corp/MoeLog.js/blob/main/RELEASING.md#what-each-commit-type-does).

## Closing a milestone

1. Open a pull request that adds `"release-as": "0.X.0"` to the `"."` package in
   `release-please-config.json`, and merge it.
2. The release pull request turns into `chore: release 0.X.0`. Review it and merge it.
3. Open a pull request that removes `release-as` and merge it. **Do not skip this step:** while
   `release-as` is set, every release pull request uses that exact version.
4. Close the milestone on GitHub.

## Publishing the images

The `images` job of `.github/workflows/release.yml` runs when a release is created. It checks out
the tag and builds `api/Dockerfile` and `web/Dockerfile`, which push to
`ghcr.io/moe-corp/moelog-server-api` and `ghcr.io/moe-corp/moelog-server-web`.

- **Only a stable version moves `MAJOR.MINOR` and `latest`.** Whoever pins `0.3` or `latest`
  never gets an alpha.
- **It authenticates with the workflow's own token** (`packages: write`). No registry credential is
  stored.
- **A failed run can be re-run** from the Actions tab. It rebuilds the tagged commit and pushes
  the same image tags again.

## Where the version lives

release-please updates all of these in the release pull request:

- `version` in `package.json`, `api/package.json` and `web/package.json`
- the image tags in `deploy/dokploy/docker-compose.yml`, marked with `x-release-please-version`
- `version` in `deploy/dokploy/meta.json`

If you add a file that carries the version, put `x-release-please-version` on the same line and add
the file to `extra-files` in `release-please-config.json`.

## Things to know

- **The release pull request's CI waits for your approval.** It is opened by `github-actions[bot]`,
  which counts as an outside contributor, and every outside pull request needs a maintainer to
  approve its workflows. Open the pull request, choose "Approve workflows to run", and merge it
  normally once `checks` passes. No need to bypass the ruleset.
- **release-please marks every 0.x release as a pre-release on GitHub.** The release workflow
  removes that flag from stable versions and marks them as latest.
