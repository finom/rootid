# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-10

### Added

- `createConfig({ length, alphabet })` makes a config string: a random prime and one of its primitive roots.
- `rootid(config)` gives `encode`, `decode` and `decodeBigInt` for that config, with `length`, `capacity` and `alphabet`.
- The `BASE64URL` (default) and `BASE62` alphabets.
