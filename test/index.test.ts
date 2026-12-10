import assert from 'node:assert/strict';
import { checkPrimeSync, getDiffieHellman } from 'node:crypto';
import test from 'node:test';
import { BASE62, BASE64URL, createConfig, rootid } from '../dist/index.js';

const FIXED = { prime: '67484402039', root: '63782339382' };

// Node's own primality test, so the library is not checked against itself.
const isStrongPrime = (p: bigint) => checkPrimeSync(p) && checkPrimeSync((p - 1n) / 2n);

test('a stored config keeps giving the same outputs', () => {
  const ids = rootid(FIXED);
  assert.equal(ids.length, 6);
  assert.equal(ids.bits, 36);
  assert.equal(ids.capacity, 67484402037n);
  assert.equal(ids.alphabet, BASE64URL);
  assert.equal(ids.prime, 67484402039n);
  assert.equal(ids.root, 63782339382n);
  assert.deepEqual(
    [0, 1, 2].map((counter) => ids.convert(counter)),
    [63782339382n, 61543600184n, 20515695496n]
  );
  assert.deepEqual(
    [0, 1, 2, 3, 1000000].map((counter) => ids.encode(counter)),
    ['7ZuUM2', '5USNA4', 'TG1KuI', 'JyWP58', 'O2W6wg']
  );
  assert.equal(ids.encode(1000000n), 'O2W6wg');
  assert.equal(rootid({ prime: 67484402039n, root: 63782339382n }).encode(3), 'JyWP58');
});

test('the invoice example of the README', () => {
  const ids = rootid({ prime: '16121783', root: '13636361' });
  assert.equal(ids.length, 4);
  assert.equal(ids.capacity, 16121781n);
  assert.deepEqual(
    [1041, 1042, 1043].map((counter) => ids.encode(counter)),
    ['Vzg4', 'ipZC', 'a1vu']
  );
  assert.ok(ids.capacity > 10_000_000n);
});

test('a config with its own alphabet carries the alphabet', () => {
  const ids = rootid({ prime: '837606347', root: '77388764', alphabet: BASE62 });
  assert.equal(ids.alphabet, BASE62);
  assert.equal(ids.length, 5);
  assert.deepEqual(
    [0, 1, 2, 3].map((counter) => ids.encode(counter)),
    ['FOsV2', 'luW8V', 'cqXfj', 'M4bjA']
  );
});

test('every counter of a small config gets its own output, and no output is 0 or 1', () => {
  for (const options of [{ length: 2 }, { bits: 8 }, { bits: 13 }, { length: 3, alphabet: '0123456789' }]) {
    const ids = rootid(createConfig(options));
    const numbers = new Set<bigint>();
    const texts = new Set<string>();
    for (let counter = 0; counter < Number(ids.capacity); counter += 1) {
      const number = ids.convert(counter);
      assert.ok(number >= 2n && number < ids.prime);
      numbers.add(number);
      const text = ids.encode(counter);
      assert.equal(text.length, ids.length);
      assert.ok([...text].every((char) => ids.alphabet.includes(char)));
      texts.add(text);
    }
    // capacity different outputs from 2 to p - 1: every one of those numbers is used exactly once
    assert.equal(numbers.size, Number(ids.capacity));
    assert.equal(texts.size, Number(ids.capacity));
    assert.equal(ids.capacity, ids.prime - 2n);
  }
});

test('createConfig gives a strong prime and a primitive root for every size', () => {
  for (let length = 2; length <= 24; length += 1) {
    const config = createConfig({ length });
    const ids = rootid(config);
    const top = 64n ** BigInt(length);
    assert.ok(isStrongPrime(ids.prime), `length ${length}`);
    assert.equal(ids.length, length);
    // the prime is in the highest eighth of the range
    assert.ok(ids.prime > top - top / 8n && ids.prime < top);
    assert.equal(typeof config.prime, 'string');
    assert.equal(config.alphabet, undefined);
  }
  for (const bits of [8, 9, 16, 31, 32, 33, 64, 100, 128, 256]) {
    const ids = rootid(createConfig({ bits }));
    assert.ok(isStrongPrime(ids.prime), `${bits} bits`);
    assert.equal(ids.bits, bits);
  }
  assert.equal(rootid(createConfig({ length: 6, alphabet: BASE62 })).alphabet, BASE62);
  assert.equal(rootid(createConfig({ length: 10, alphabet: '01' })).length, 10);
});

test('the large sizes use the standard Diffie-Hellman primes', () => {
  for (const [bits, group] of [
    [2048, 'modp14'],
    [3072, 'modp15'],
    [4096, 'modp16'],
  ] as const) {
    const ids = rootid(createConfig({ bits }));
    assert.equal(ids.prime, BigInt(`0x${getDiffieHellman(group).getPrime('hex')}`));
    assert.ok(isStrongPrime(ids.prime));
    assert.equal(ids.bits, bits);
    const [first, second, last] = [ids.convert(0), ids.convert(1), ids.convert(ids.capacity - 1n)];
    assert.equal(first, ids.root);
    assert.equal(second, (ids.root * ids.root) % ids.prime);
    assert.notEqual(last, first);
    assert.equal(ids.encode(0).length, ids.length);
  }
});

test('two configs of the same size give different outputs', () => {
  const [a, b] = [rootid(createConfig()), rootid(createConfig())];
  assert.equal(a.length, 6);
  assert.notDeepEqual(
    [1, 2, 3, 4].map((counter) => a.encode(counter)),
    [1, 2, 3, 4].map((counter) => b.encode(counter))
  );
});

test('your own numbers are accepted when they are a strong prime and its primitive root', () => {
  // 1019 = 2 * 509 + 1, and 2 is a primitive root of it
  const ids = rootid({ prime: '1019', root: '2' });
  assert.deepEqual(
    [0, 1, 2, 9].map((counter) => ids.convert(counter)),
    [2n, 4n, 8n, 5n] // 2^10 = 1024 = 1019 + 5
  );
  assert.equal(ids.capacity, 1017n);
  assert.equal(new Set(Array.from({ length: 1017 }, (_, counter) => ids.convert(counter))).size, 1017);
  assert.equal(rootid({ prime: 1019n, root: 7n, alphabet: '0123456789' }).length, 4);
});

test('rootid refuses numbers that would make outputs repeat', () => {
  const bad = (config: unknown, why: RegExp) =>
    assert.throws(
      () => rootid(config as never),
      (error) => error instanceof TypeError && why.test(error.message)
    );
  bad(undefined, /object/);
  bad('1019.2', /object/);
  bad({}, /whole numbers/);
  bad({ prime: '1019' }, /whole numbers/);
  bad({ prime: 1019, root: 2 }, /whole numbers/);
  bad({ prime: '1019x', root: '2' }, /whole numbers/);
  bad({ prime: '-1019', root: '2' }, /whole numbers/);
  bad({ prime: '1023', root: '2' }, /strong prime/); // 3 * 11 * 31
  bad({ prime: '1021', root: '10' }, /strong prime/); // a prime, but 1020 = 2 * 2 * 3 * 5 * 17
  bad({ prime: '1013', root: '3' }, /strong prime/); // a prime, but 506 = 2 * 11 * 23
  bad({ prime: '1018', root: '3' }, /even/);
  bad({ prime: '5', root: '2' }, /too small/);
  bad({ prime: '1019', root: '3' }, /primitive root/); // 3 = 2^2 * ... a square: its powers reach half the numbers
  bad({ prime: '1019', root: '4' }, /primitive root/);
  bad({ prime: '1019', root: '1' }, /primitive root/);
  bad({ prime: '1019', root: '1018' }, /primitive root/); // -1: only two powers
  bad({ prime: '1019', root: '1019' }, /primitive root/);
  bad({ prime: '1019', root: '2', alphabet: 'aab' }, /different/);
  bad({ prime: '1019', root: '2', alphabet: 'a b' }, /ASCII/);
  // what a wrong root would do: the outputs of 3 repeat after 509 counters
  assert.equal(3n ** 510n % 1019n, 3n);
});

test('convert and encode refuse what is not a counter of the config', () => {
  const ids = rootid(FIXED);
  for (const call of [ids.convert, ids.encode]) {
    assert.throws(() => call(-1), RangeError);
    assert.throws(() => call(ids.capacity), RangeError);
    assert.throws(() => call(1.5), TypeError);
    assert.throws(() => call(Number.NaN), TypeError);
    assert.throws(() => call(2 ** 60), TypeError);
    assert.throws(() => call('1' as never), TypeError);
  }
  assert.equal(ids.encode(ids.capacity - 1n).length, 6);
});

test('createConfig refuses sizes and alphabets it cannot use', () => {
  assert.throws(() => createConfig({ length: 0 }), RangeError);
  assert.throws(() => createConfig({ length: 2.5 }), RangeError);
  assert.throws(() => createConfig({ length: 342 }), RangeError);
  assert.throws(() => createConfig({ bits: 2049 }), RangeError);
  assert.throws(() => createConfig({ bits: 7 }), RangeError);
  assert.throws(() => createConfig({ bits: 4097 }), RangeError);
  assert.throws(() => createConfig({ bits: 16.5 }), RangeError);
  assert.throws(() => createConfig({ length: 6, bits: 36 }), TypeError);
  assert.throws(() => createConfig({ length: 1, alphabet: '01' }), /no strong prime/); // the range holds 2 only
  assert.throws(() => createConfig({ alphabet: 'abca' }), TypeError);
  assert.throws(() => createConfig({ alphabet: 'a' }), TypeError);
  assert.throws(() => createConfig({ alphabet: 'ab cd' }), TypeError);
  assert.throws(() => createConfig({ alphabet: 'abcé' }), TypeError);
  assert.throws(() => createConfig({ alphabet: 42 as never }), TypeError);
});

test('crack finds the counter of a small config', () => {
  for (const options of [{ bits: 8 }, { length: 2 }, { length: 3 }, { length: 4 }, { length: 5 }, { bits: 34 }]) {
    const ids = rootid(createConfig(options));
    for (const counter of [0n, 1n, 2n, 3n, ids.capacity / 3n, ids.capacity - 2n, ids.capacity - 1n]) {
      const fromText = ids.crack(ids.encode(counter));
      assert.equal(fromText.counter, counter);
      assert.equal(ids.crack(ids.convert(counter)).counter, counter);
      assert.ok(fromText.steps >= 0 && fromText.seconds >= 0);
    }
  }
});

test('crack finds a small counter by counting, whatever the size of the prime', () => {
  for (const bits of [36, 128, 2048]) {
    const ids = rootid(createConfig({ bits }));
    const result = ids.crack(ids.encode(54321), { maxSeconds: 20 });
    assert.equal(result.counter, 54321n);
    assert.equal(result.method, 'counting');
    assert.equal(result.steps, 54321);
  }
});

test('crack gives up on a large prime when the time runs out', () => {
  const ids = rootid(createConfig({ bits: 128 }));
  const result = ids.crack(ids.encode(123456789), { maxSeconds: 0.2 });
  assert.equal(result.counter, null);
  assert.equal(result.method, 'search');
  assert.ok(result.steps > 0);
  assert.ok(result.seconds >= 0.2 && result.seconds < 2);
});

test('crack refuses what is not an output', () => {
  const ids = rootid(FIXED);
  assert.throws(() => ids.crack('7ZuUM'), RangeError);
  assert.throws(() => ids.crack('7ZuUM2x'), RangeError);
  assert.throws(() => ids.crack('7ZuUM!'), RangeError);
  assert.throws(() => ids.crack('AAAAAA'), RangeError); // 0
  assert.throws(() => ids.crack('AAAAAB'), RangeError); // 1, the number that is left out
  assert.throws(() => ids.crack('______'), RangeError); // above the prime
  assert.throws(() => ids.crack(0n), RangeError);
  assert.throws(() => ids.crack(ids.prime), RangeError);
  assert.throws(() => ids.crack(42 as never), TypeError);
  assert.equal(ids.crack(2n).counter !== null, true);
});

test('estimate grows with the prime and names the method', () => {
  const sizes = [16, 36, 64, 128, 512, 2048, 3072, 4096];
  const estimates = sizes.map((bits) => rootid(createConfig({ bits })).estimate());
  for (let i = 1; i < estimates.length; i += 1) {
    assert.ok((estimates[i]?.seconds ?? 0) >= (estimates[i - 1]?.seconds ?? 0), `${sizes[i]} bits`);
  }
  // small primes: the search, timed on this computer, so only the smallest sizes are sure to stay under the hour
  assert.equal(estimates[0]?.method, 'search');
  assert.equal(estimates[0]?.text, 'under a second');
  assert.equal(estimates[1]?.method, 'search');
  // large primes: the sieve, which does not depend on this computer
  assert.equal(estimates[5]?.method, 'sieve');
  assert.equal(estimates[5]?.text, '150,000 lives of the universe');
  assert.match(estimates[7]?.text ?? '', /^10\^\d+ lives of the universe$/);
  // between the two, where the sieve formula is too kind, it says so
  assert.equal(estimates[3]?.text, 'an hour or less');
});

test('estimate agrees with what crack really takes', () => {
  const ids = rootid(createConfig({ length: 7 }));
  const guess = ids.estimate().seconds;
  // counters spread over the whole range; small ones would be found by counting
  const far = (i: number) => (0x9e3779b97f4a7c15n * BigInt(i + 1)) % ids.capacity;
  let total = 0;
  for (let i = 0; i < 8; i += 1) {
    const result = ids.crack(ids.encode(far(i)), { maxSeconds: 60 });
    assert.equal(result.counter, far(i));
    assert.equal(result.method, 'search');
    total += result.seconds;
  }
  const real = total / 8;
  assert.ok(guess > real / 3 && guess < real * 3, `estimate ${guess} s, measured ${real} s`);
});
