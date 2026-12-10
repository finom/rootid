# rootid

[![CI](https://github.com/finom/rootid/actions/workflows/ci.yml/badge.svg)](https://github.com/finom/rootid/actions/workflows/ci.yml) [![npm version](https://img.shields.io/npm/v/rootid.svg?color=brightgreen)](https://www.npmjs.com/package/rootid) [![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/finom/rootid/badge)](https://scorecard.dev/viewer/?uri=github.com/finom/rootid)

A number goes in, another number comes out. No two inputs give the same output, and finding the input from the output gets harder as the numbers grow.

```ts
ids.encode(1); // '5USNA4'
ids.encode(2); // 'TG1KuI'
ids.encode(3); // 'JyWP58'
```

The everyday use is short public IDs. A UUID is unique but 36 characters long. A database counter is short, but it tells every visitor how many orders you have and what the next link will be. rootid turns the counter into a few characters that look random and never collide. Store the result next to the row, as in `thing/5USNA4`.

![The first 600 counters of a config and their outputs, scattered over the whole range](images/scatter.svg)

## Install

```bash
npm install rootid
```

## Use

Make the two numbers once and store them, for example in your app's config.

```ts
import { createConfig } from 'rootid';

console.log(createConfig({ length: 6 }));
// { prime: '67484402039', root: '63782339382' }
```

Then convert counters:

```ts
import { rootid } from 'rootid';

const ids = rootid({ prime: '67484402039', root: '63782339382' });

ids.encode(1000000); // 'O2W6wg'
ids.convert(1000000); // 15944363040n, the same output as a number
```

The same numbers and the same counter always give the same output. rootid stores nothing, and nothing is random after `createConfig`.

## Pick a size

The size of the prime decides two things: how many outputs there are, and how long it takes to find the counter behind an output.

| Size                          | Outputs                  | Time to find the counter      |
| ----------------------------- | ------------------------ | ----------------------------- |
| `length: 4`                   | 14 million               | 0.0002 seconds                |
| `length: 6`                   | 60 billion               | 0.03 seconds                  |
| `length: 8`                   | 246 trillion             | 2 seconds                     |
| `length: 11`                  | 64 billion billion       | about an hour                 |
| `bits: 512` (86 characters)   | a number of 154 digits   | about 3 months                |
| `bits: 2048` (342 characters) | a number of 617 digits   | 150,000 lives of the universe |
| `bits: 4096` (683 characters) | a number of 1,234 digits | 10^17 lives of the universe   |

The first three rows are measured with `crack` on one core of an Apple M4 Pro. The rest come from `estimate` and are rough.

So a short ID keeps the counter from visitors and from anyone who is not trying hard. An attacker with a laptop gets through it. Real protection starts at 2048 bits, the size Diffie-Hellman key exchange uses.

`length` counts characters of the default alphabet (`A-Z`, `a-z`, `0-9`, `-`, `_`). `bits` sets the size of the prime directly. For 2048, 3072 and 4096 bits `createConfig` takes the standard primes of [RFC 3526](https://www.rfc-editor.org/rfc/rfc3526), because finding a prime that large takes minutes to hours. The root is still random.

## What it hides

rootid hides the counter behind an output. Getting it back is the discrete logarithm problem, and the table above says how long that takes.

It does not hide the pattern between outputs. Each output is the one before it multiplied by the root. Someone who sees six outputs made in a row can compute the prime and the root, and then the next outputs. This holds at every size, and [test/limits.test.ts](test/limits.test.ts) does it in a few lines.

Use rootid for order numbers, short links and public record IDs. For passwords, tokens and anything that grants access, use random bytes.

## Break it yourself

```ts
ids.crack('O2W6wg');
// { counter: 1000000n, steps: 290120, seconds: 0.037 }

ids.estimate();
// { method: 'search', seconds: 0.035, text: 'under a second' }
```

`crack` attacks an output the way an attacker would, with Pollard's rho, the usual search for a prime of this kind. It stops after `maxSeconds` (10 by default) and then returns `counter: null`. Run it on your own config to see how much time your size buys.

`estimate` tells the time without doing the work. For a small prime it times `crack` on this computer. For a large one it scales from the largest prime ever broken this way: 240 digits, about 3,200 core-years, in 2019.

## Your own numbers

`rootid()` takes any pair, including one you worked out yourself. It checks the pair first and throws a `TypeError` that says what is wrong:

```ts
rootid({ prime: '1019', root: '2' }); // fine: 1019 = 2 × 509 + 1, and 2 is a primitive root

rootid({ prime: '1021', root: '10' });
// the prime must be a strong prime: p and (p - 1) / 2 are both prime

rootid({ prime: '1019', root: '3' });
// the root is not a primitive root of the prime, so outputs would repeat
```

A pair that passes does not produce repeats.

## Other alphabets

```ts
import { BASE62, createConfig } from 'rootid';

createConfig({ length: 6, alphabet: BASE62 }); // letters and digits only
createConfig({ length: 9, alphabet: '0123456789' }); // or any characters of your own
```

The alphabet is stored in the config next to the two numbers.

## API

- `createConfig({ length = 6, bits, alphabet })` returns `{ prime, root }`, plus `alphabet` when it is not the default.
- `rootid({ prime, root, alphabet })` returns:
  - `convert(counter)`: the output as a bigint, from 2 to `prime - 1`.
  - `encode(counter)`: the same output as text, always `length` characters.
  - `crack(output, { maxSeconds = 10 })`: `{ counter, steps, seconds }`.
  - `estimate()`: `{ method, seconds, text }`.
  - `length`, `capacity`, `bits`, `alphabet`, `prime`, `root`.

A counter is a whole number from `0` to `capacity - 1`, as a number or a bigint. One conversion takes about 2 microseconds at 6 characters and up to 8 milliseconds at 2048 bits.

## How it works

The output of counter `n` is

```
g^(n + 1) mod p
```

where `p` is a prime and `g` is a primitive root of `p`: a number whose powers go through every value from 1 to `p - 1` once before they repeat. That is why two counters never share an output.

Finding a primitive root is the hard part. No formula gives one, and testing a candidate needs the prime factors of `p - 1`. rootid uses only strong primes, where `p = 2q + 1` and `q` is a prime too. The factors of `p - 1` are then 2 and `q`, and the test is one line: `g^q mod p` must be `p - 1`.

Strong primes are also the ones that make the way back as hard as it can be. My [thesis](https://github.com/finom/discrete-log-thesis) shows what happens with the other kind.

## License

[MIT](LICENSE)
