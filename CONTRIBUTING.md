# Contributing

## Requirements for a change

- `npm test` must pass. It builds, type-checks the tests, lints with Biome, and runs the suite.
- Formatting and lint rules come from [biome.json](./biome.json). Run `npm run lint:fix` before opening a pull request.
- TypeScript runs in `strict` mode. New code type-checks without suppressions.
- Every change in behaviour ships with a test in `test/`.
- A config string made by one version must keep giving the same IDs in every later version. A change that breaks this needs a new config prefix.
- Changes that affect users are recorded in [CHANGELOG.md](./CHANGELOG.md).
- Commit messages are short and plain, like the existing history.

## Reporting

Bugs and proposals go to [GitHub issues](https://github.com/finom/rootid/issues).

Security reports follow [SECURITY.md](./SECURITY.md).
