# Changesets

For a pull request with a user-visible change, run `pnpm changeset` and add the file it writes to
this directory: the package it affects (`honoman`), the bump (patch / minor / major) and a summary
of the change.

At release time, `pnpm changeset:version` turns the files collected here into the new `version` in
the package's `package.json` and an entry in its `CHANGELOG.md`. See
[Changesets](https://github.com/changesets/changesets) for details.

On `main`, the Release workflow (`.github/workflows/release.yml`) does this for you: it opens a
"Version Packages" pull request while changesets are pending, and once that is merged it publishes
`honoman` to the VS Code Marketplace through OIDC trusted publishing.
