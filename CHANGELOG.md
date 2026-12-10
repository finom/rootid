# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-10

### Added

- `createConfig({ length, bits, alphabet })` makes the two numbers: a random strong prime (`p = 2q + 1`) and a random primitive root of it. For 2048, 3072 and 4096 bits the prime is the standard one of RFC 3526.
- `rootid({ prime, root, alphabet })` checks the numbers and gives `convert` (number out) and `encode` (text out), with `length`, `capacity`, `bits`, `alphabet`, `prime` and `root`.
- `crack(output)` plays an attacker who has the two numbers: it tries the counters 0, 1, 2... and then searches with Pollard's rho. `estimate()` tells how long the search would take.
- The `BASE64URL` (default) and `BASE62` alphabets.
