# rootid

[![CI](https://github.com/finom/rootid/actions/workflows/ci.yml/badge.svg)](https://github.com/finom/rootid/actions/workflows/ci.yml) [![npm version](https://img.shields.io/npm/v/rootid.svg?color=brightgreen)](https://www.npmjs.com/package/rootid) [![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/finom/rootid/badge)](https://scorecard.dev/viewer/?uri=github.com/finom/rootid)

Turn 1, 2, 3... into short random-looking IDs that never repeat. Reversible, zero dependencies.

```ts
ids.encode(1); // 'jHgHWI'
ids.encode(2); // 'xw5R2d'
ids.encode(3); // 'fNIxFO'

ids.decode('fNIxFO'); // 3
```

A UUID is unique but 36 characters long. A database counter is short, but it tells everyone how many orders you have and what the next link will be. rootid gives you the short one without the giveaway: 6 characters cover 60 billion IDs.

![The first 600 counters of a config and their IDs, scattered over the whole range](images/scatter.svg)

## Install

```bash
npm install rootid
```

## Use

Make a config once and store it, for example in an environment variable. It is one short string.

```ts
import { createConfig } from 'rootid';

console.log(createConfig({ length: 6 }));
// rootid1.ue9jy5b.ax09gbw
```

Then turn counters into IDs and back:

```ts
import { rootid } from 'rootid';

const ids = rootid('rootid1.ue9jy5b.ax09gbw');

ids.encode(1000000); // '7KDmr7'
ids.decode('7KDmr7'); // 1000000
ids.decode('hello!'); // null: not an ID of this config
```

The same config and the same counter always give the same ID. Nothing is stored and nothing is random after `createConfig`. Use the row number from your database as the counter.

## Pick a length

With the default alphabet (`A-Z`, `a-z`, `0-9`, `-`, `_`):

| Length | IDs you get, at least | Encode | Decode |
| ------ | --------------------- | ------ | ------ |
| 4      | 14 million            | 0.4 µs | 4 µs   |
| 5      | 939 million           | 0.5 µs | 4 µs   |
| 6      | 60 billion            | 1.5 µs | 13 µs  |
| 8      | 246 trillion          | 2 µs   | 17 µs  |
| 11     | 64 billion billion    | 12 µs  | 123 µs |

The times are for one core of an Apple M4 Pro. `ids.capacity` tells the exact number of IDs of a config. `encode` throws when the counter goes past it.

For letters and digits only, pass another alphabet:

```ts
import { BASE62, createConfig } from 'rootid';

createConfig({ length: 6, alphabet: BASE62 });
createConfig({ length: 9, alphabet: '0123456789' }); // or any characters of your own
```

## API

- `createConfig({ length = 6, alphabet = BASE64URL })` returns a new config string.
- `rootid(config)` returns:
  - `encode(counter)`: the ID of a counter from `0` to `capacity - 1`. Takes a number or a bigint.
  - `decode(id)`: the counter, or `null` when the string is not an ID of this config.
  - `decodeBigInt(id)`: the same as a bigint, for lengths above 8, where counters outgrow JavaScript numbers.
  - `length`, `capacity`, `alphabet`.

`rootid()` checks the config and throws a `TypeError` when it is damaged.

## Not a secret

The IDs look random. They are not secret. Someone who knows the method and sees a few IDs in a row can work out the others. Use rootid for order numbers, short links and public record IDs. Do not use it for passwords, tokens or anything that grants access.

## How it works

The config holds a prime `p` and a number `g` called a primitive root of `p`. The ID of counter `n` is

```
g^(n + 1) mod p
```

written in the alphabet. The powers of a primitive root go through every number from 1 to `p - 1` once before they repeat, and that is why two counters never share an ID.

`decode` has to undo that: find `n` from the ID. This is the discrete logarithm problem. For most primes it is far too slow, and public-key cryptography counts on that.

rootid needs the opposite, a `decode` that takes microseconds. So `createConfig` does not take just any prime. It builds one where `p - 1` is a product of small primes, and for such a prime the problem is easy. My [thesis](https://github.com/finom/discrete-log-thesis) shows why a prime like that is a disaster in cryptography. Here the same property is what makes `decode` fast.

## License

[MIT](LICENSE)
