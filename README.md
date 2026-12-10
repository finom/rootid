# rootid

[![CI](https://github.com/finom/rootid/actions/workflows/ci.yml/badge.svg)](https://github.com/finom/rootid/actions/workflows/ci.yml) [![npm version](https://img.shields.io/npm/v/rootid.svg?color=brightgreen)](https://www.npmjs.com/package/rootid) [![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/finom/rootid/badge)](https://scorecard.dev/viewer/?uri=github.com/finom/rootid) [![OpenSSF Best Practices](https://www.bestpractices.dev/projects/17953/badge)](https://www.bestpractices.dev/projects/17953)

A number goes in, a pseudo-random number comes out, and no two inputs give the same output.

```ts
ids.encode(1); // '5USNA4'
ids.encode(2); // 'TG1KuI'
ids.encode(3); // 'JyWP58'
```

For IDs that are short, unique and do not show the counter behind them.

## A real case

A product I once worked on had plain numbers in its links: `/1`, `/2`, `/3`. The client did not want anyone to see the count. This method hid it and kept the link shorter than a UUID.

Take invoices. A business expects about 10 million of them at most, and 4 characters hold 16 million.

- a counter, `invoice/1041`: short, but shows the count and the next link
- a UUID, `invoice/7c9e6679-7425-40de-944b-e07fc1f90ae7`: hides the count, 36 characters
- rootid, `invoice/Vzg4`: hides the count, 4 characters

```ts
const ids = rootid({ prime: '16121783', root: '13636361' }); // from createConfig({ length: 4 })

ids.encode(1041); // 'Vzg4'  ->  invoice/Vzg4
ids.encode(1042); // 'ipZC'  ->  invoice/ipZC
ids.encode(1043); // 'a1vu'  ->  invoice/a1vu
ids.capacity; // 16121781n: room for every invoice the business will ever issue
```

The IDs land all over the range:

![The first 600 invoice numbers of the business and their IDs, scattered over the whole range](images/scatter.svg)

## Install

```bash
npm install rootid
```

## Use

Make the two numbers once. Store them and keep them secret.

```ts
import { createConfig, rootid } from 'rootid';

createConfig({ length: 6 });
// { prime: '67484402039', root: '63782339382' }

const ids = rootid({ prime: '67484402039', root: '63782339382' });

ids.encode(1000000); // 'O2W6wg'
ids.convert(1000000); // 15944363040n, the same output as a number
```

The two numbers can be strings (environment variables, JSON) or bigints:

```ts
rootid({ prime: process.env.ROOTID_PRIME, root: process.env.ROOTID_ROOT });
rootid({ prime: 1019n, root: 2n });
```

## Compared with a UUID

|                | UUID v4                        | rootid                                       |
| -------------- | ------------------------------ | -------------------------------------------- |
| Length         | 36 characters                  | you choose; 6 characters give 60 billion IDs |
| Unique         | almost certainly: it is random | always: the math rules a repeat out          |
| Needs          | nothing                        | a counter and the two stored numbers         |
| Can be guessed | no                             | no, while the two numbers stay secret        |

| Length | IDs you get, at least            |
| ------ | -------------------------------- |
| 4      | 14 million                       |
| 6      | 60 billion                       |
| 8      | 246 trillion                     |
| 11     | 64 billion billion               |
| 21     | more than there are random UUIDs |

## How secret it is

Uncrackable while the prime and the root are private and nobody knows the counters behind several IDs.

With about six such IDs the two numbers can be worked out. Even then the attacker learns only the count, which plain `invoice/1041` links show anyway.

⚠️ Not recommended for passwords or tokens.

## Break it yourself

```ts
ids.crack('O2W6wg');
// { counter: 1000000n, method: 'counting', steps: 1000000, seconds: 0.03 }

ids.estimate();
// { method: 'search', seconds: 0.035, text: 'under a second' }
```

`crack` plays an attacker who has your two numbers: it tries the counters 0, 1, 2..., then runs a real search, and gives up after `maxSeconds` (10 by default). `estimate` says how long the search would take. At 6 characters that is 0.03 seconds. At `bits: 2048` it is 150,000 lives of the universe.

## More

```ts
import { BASE62, createConfig } from 'rootid';

createConfig({ bits: 2048 }); // any size up to 2048 bits, or 3072, or 4096
createConfig({ length: 6, alphabet: BASE62 }); // letters and digits only
createConfig({ length: 9, alphabet: '0123456789' }); // or your own characters
```

Your own numbers work too. `rootid()` checks every pair and says what is wrong:

```ts
rootid({ prime: '1019', root: '2' }); // fine

rootid({ prime: '1021', root: '10' });
// the prime must be a strong prime: p and (p - 1) / 2 are both prime

rootid({ prime: '1019', root: '3' });
// the root is not a primitive root of the prime, so outputs would repeat
```

## API

- `createConfig({ length = 6, bits, alphabet })` returns `{ prime, root }`, plus `alphabet` when it is not the default.
- `rootid({ prime, root, alphabet })` returns:
  - `convert(counter)`: the output as a bigint.
  - `encode(counter)`: the same output as text, always `length` characters.
  - `crack(output, { maxSeconds = 10 })`: `{ counter, method, steps, seconds }`.
  - `estimate()`: `{ method, seconds, text }`.
  - `length`, `capacity`, `bits`, `alphabet`, `prime`, `root`.

A counter is a whole number from `0` to `capacity - 1`, as a number or a bigint.

## How it works

The output of counter $n$ is

$$g^{n+1} \bmod p$$

where $p$ is a prime and $g$ is a primitive root of $p$: a number whose powers go through every value from 1 to $p - 1$ once before they repeat. So two counters never share an output.

rootid uses only strong primes, $p = 2q + 1$ with $q$ prime. With them the factors of $p - 1$ give no shortcut on the way back. My [thesis](https://github.com/finom/discrete-log-thesis) shows what happens with the other kind.

## License

[MIT](LICENSE)
