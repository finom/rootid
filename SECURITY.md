# Security policy

## Supported versions

The latest published release is supported.

## Reporting a vulnerability

Report privately through GitHub's [security advisory form](https://github.com/finom/rootid/security/advisories/new). Please do not open a public issue.

The package has no runtime dependencies and performs no I/O.

rootid IDs are not secrets. Anyone who sees a few IDs in a row can work out the rest, and that is by design, not a vulnerability. Do not use them as passwords, tokens or access keys.
