# Security policy

## Supported versions

The latest published release is supported.

## Reporting a vulnerability

Report privately through GitHub's [security advisory form](https://github.com/finom/rootid/security/advisories/new). Please do not open a public issue.

The package has no runtime dependencies and performs no I/O.

The prime and the root are meant to be kept secret. Two things are known and documented in the README, so they are not vulnerabilities: someone who sees several outputs made in a row can compute the two numbers, and with the two numbers small counters and small primes can be searched through (`crack` does it). Do not use rootid outputs as passwords, tokens or access keys.
