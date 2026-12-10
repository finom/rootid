# rootid

[![CI](https://github.com/finom/rootid/actions/workflows/ci.yml/badge.svg)](https://github.com/finom/rootid/actions/workflows/ci.yml) [![npm version](https://img.shields.io/npm/v/rootid.svg?color=brightgreen)](https://www.npmjs.com/package/rootid) [![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/finom/rootid/badge)](https://scorecard.dev/viewer/?uri=github.com/finom/rootid)

A number goes in, a pseudo-random number comes out, and no two inputs give the same output.

```ts
ids.encode(1); // '5USNA4'
ids.encode(2); // 'TG1KuI'
ids.encode(3); // 'JyWP58'
```

Use it when you want IDs that are short, unique and do not show the counter behind them. Store the ID next to the row.

## A real case

A product I once worked on had plain numbers in its links: `/1`, `/2`, `/3`. The client did not want anyone to see the count. This method hid it and kept the link shorter than a UUID.

Take invoices. A business expects about 10 million of them at most, and 4 characters hold 16 million.

![Three invoices numbered by a counter, by a UUID and by rootid; rootid hides the count in 4 characters](images/invoices.svg)

```ts
const ids = rootid({ prime: '16121783', root: '13636361' }); // from createConfig({ length: 4 })

ids.encode(1041); // 'Vzg4'  ->  invoice/Vzg4
ids.encode(1042); // 'ipZC'  ->  invoice/ipZC
ids.encode(1043); // 'a1vu'  ->  invoice/a1vu
ids.capacity; // 16121781n: room for every invoice the business will ever issue
```

Invoices are issued one after another, and their IDs land all over the range:

![The first 600 invoice numbers of the business and their IDs, scattered over the whole range](images/scatter.svg)

## Install

```bash
npm install rootid
```

## Use

Make the two numbers once. Store them and keep them secret.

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

The same numbers and the same counter always give the same output.

The two numbers can be strings or bigints. Strings fit environment variables and JSON:

```ts
rootid({ prime: process.env.ROOTID_PRIME, root: process.env.ROOTID_ROOT }); // strings
rootid({ prime: 1019n, root: 2n }); // bigints
```

## Compared with a UUID

|                | UUID v4                        | rootid                                       |
| -------------- | ------------------------------ | -------------------------------------------- |
| Length         | 36 characters                  | you choose; 6 characters give 60 billion IDs |
| Unique         | almost certainly: it is random | always: the math rules a repeat out          |
| Needs          | nothing                        | a counter and the two stored numbers         |
| Can be guessed | no                             | no, while the two numbers stay secret        |

| Length | IDs you get, at least     |
| ------ | ------------------------- |
| 4      | 14 million                |
| 6      | 60 billion                |
| 8      | 246 trillion              |
| 11     | 64 billion billion        |
| 21     | more than there are UUIDs |

`length` counts characters of the default alphabet: `A-Z`, `a-z`, `0-9`, `-`, `_`.

## How secret it is

rootid is uncrackable while two things hold: the prime and the root are private, and the attacker does not know the sequence, meaning which inputs stand behind the outputs he sees. Then nobody can tell the input from an output, at any size. An output fits countless combinations of prime, root and input, and there is nothing to check a guess against.

Getting past it takes a lot. Someone needs about six IDs made one after another, has to know they are neighbours, and has to know the method. Only then can he compute the two numbers and read the counters. With gaps between the IDs the trick does not work. [test/limits.test.ts](test/limits.test.ts) runs both cases.

And the worst case is mild. He ends up seeing what plain `invoice/1041` links show to everyone: the count and the next link. Every ID stays unique and every link keeps working.

So rootid fits invoices, product pages, client records and anything else where the count is nobody's business. An ID is a name, never a key: who may open the page is still for your access rules to decide. For passwords and tokens, use random bytes.

## Break it yourself

```ts
ids.crack('O2W6wg');
// { counter: 1000000n, method: 'counting', steps: 1000000, seconds: 0.03 }

ids.estimate();
// { method: 'search', seconds: 0.035, text: 'under a second' }
```

`crack` plays the attacker who already has your two numbers. It tries the counters 0, 1, 2... up to a million, then runs a real search (Pollard's rho). It stops after `maxSeconds`, 10 by default, and then returns `counter: null`.

`estimate` says how long the search takes for a counter anywhere in the range:

| Size                          | Search time                   |
| ----------------------------- | ----------------------------- |
| `length: 6`                   | 0.03 seconds                  |
| `length: 8`                   | 2 seconds                     |
| `length: 11`                  | about an hour                 |
| `bits: 2048` (342 characters) | 150,000 lives of the universe |

The first two rows are measured on one core of an Apple M4 Pro. The others are rough: the last one is scaled from the largest prime ever broken this way, 240 digits in about 3,200 core-years (2019).

## Sizes above a short ID

`createConfig({ bits: 2048 })` sets the size of the prime directly, up to 8192 bits. For 2048, 3072 and 4096 bits it takes the standard primes of [RFC 3526](https://www.rfc-editor.org/rfc/rfc3526), because finding a prime that large takes minutes to hours. The root is still random.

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
  - `crack(output, { maxSeconds = 10 })`: `{ counter, method, steps, seconds }`.
  - `estimate()`: `{ method, seconds, text }`.
  - `length`, `capacity`, `bits`, `alphabet`, `prime`, `root`.

A counter is a whole number from `0` to `capacity - 1`, as a number or a bigint. One conversion takes about 2 microseconds at 6 characters.

## How it works

The output of counter $n$ is

$$g^{n+1} \bmod p$$

where $p$ is a prime and $g$ is a primitive root of $p$: a number whose powers go through every value from 1 to $p - 1$ once before they repeat. That is why two counters never share an output.

Finding a primitive root is the hard part. No formula gives one, and testing a candidate needs the prime factors of $p - 1$. rootid uses only strong primes, where $p = 2q + 1$ and $q$ is a prime too. The factors of $p - 1$ are then 2 and $q$, and the test is one line:

$$g^{q} \bmod p = p - 1$$

Strong primes also make the way back as hard as it can be. My [thesis](https://github.com/finom/discrete-log-thesis) shows what happens with the other kind.

## License

[MIT](LICENSE)
