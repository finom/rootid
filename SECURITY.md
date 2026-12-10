# Security policy

## Supported versions

The latest published release is supported.

## Reporting a vulnerability

Report privately through GitHub's [security advisory form](https://github.com/finom/rootid/security/advisories/new). Please do not open a public issue.

The package has no runtime dependencies and performs no I/O.

Two things are known and documented in the README, so they are not vulnerabilities: a small prime can be searched through (`crack` does it), and someone who sees several outputs in a row can compute the next ones. Do not use rootid outputs as passwords, tokens or access keys.
