import assert from 'node:assert/strict';
import test from 'node:test';
import { createConfig, rootid } from '../dist/index.js';

// The README says what rootid does not hide. These tests show it, so the claim stays honest.

const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b));

const inverse = (value: bigint, modulus: bigint): bigint => {
  let [a, b, x, y] = [value % modulus, modulus, 1n, 0n];
  while (b > 0n) {
    const quotient = a / b;
    [a, b] = [b, a - quotient * b];
    [x, y] = [y, x - quotient * y];
  }
  return ((x % modulus) + modulus) % modulus;
};

test('someone who sees six outputs in a row can work out the prime, the root and the next output', () => {
  for (const options of [{ length: 6 }, { bits: 64 }, { bits: 256 }, { bits: 2048 }]) {
    const ids = rootid(createConfig(options));
    const seen = [100, 101, 102, 103, 104, 105].map((counter) => ids.convert(counter));
    // Each output is the one before it times the root, so b * b - a * c is a multiple of the prime.
    let multiple = 0n;
    for (let i = 0; i + 2 < seen.length; i += 1) {
      const [a, b, c] = [seen[i] ?? 0n, seen[i + 1] ?? 0n, seen[i + 2] ?? 0n];
      multiple = gcd(multiple, b * b - a * c);
    }
    // small leftover factors are divided out
    for (let small = 2n; small < 10000n; small += 1n)
      while (multiple % small === 0n && multiple > ids.prime) multiple /= small;
    assert.equal(multiple, ids.prime);
    const root = ((seen[1] ?? 0n) * inverse(seen[0] ?? 0n, multiple)) % multiple;
    assert.equal(root, ids.root);
    assert.equal(((seen[5] ?? 0n) * root) % multiple, ids.convert(106));
  }
});

test('with the prime and the root in hand, a small counter is found by counting, even at 2048 bits', () => {
  const secret = rootid(createConfig({ bits: 2048 }));
  const output = secret.encode(54321);
  // the attacker rebuilds the converter from the two numbers and counts
  const attacker = rootid({ prime: secret.prime, root: secret.root });
  const result = attacker.crack(output, { maxSeconds: 20 });
  assert.equal(result.counter, 54321n);
  assert.equal(result.method, 'counting');
});

test('the neighbour trick fails on outputs with gaps between them', () => {
  for (const options of [{ length: 6 }, { bits: 256 }]) {
    const ids = rootid(createConfig(options));
    const seen = [100, 250, 513, 1024, 4000, 9999].map((counter) => ids.convert(counter));
    let multiple = 0n;
    for (let i = 0; i + 2 < seen.length; i += 1) {
      const [a, b, c] = [seen[i] ?? 0n, seen[i + 1] ?? 0n, seen[i + 2] ?? 0n];
      multiple = gcd(multiple, b * b - a * c);
    }
    assert.notEqual(multiple % ids.prime, 0n);
  }
});

test('outputs with gaps give the prime away to someone who knows the gaps', () => {
  for (const options of [{ length: 6 }, { bits: 256 }]) {
    const ids = rootid(createConfig(options));
    const counters = [500, 503, 504, 510, 511, 515, 517];
    const seen = counters.map((counter) => ids.convert(counter));
    let multiple = 0n;
    for (let i = 0; i + 2 < seen.length; i += 1) {
      const [a, b, c] = [seen[i] ?? 0n, seen[i + 1] ?? 0n, seen[i + 2] ?? 0n];
      const [first, second] = [
        (counters[i + 1] ?? 0) - (counters[i] ?? 0),
        (counters[i + 2] ?? 0) - (counters[i + 1] ?? 0),
      ];
      // b / a = g^first and c / b = g^second, so b^(first + second) = a^second * c^first modulo the prime
      multiple = gcd(multiple, b ** BigInt(first + second) - a ** BigInt(second) * c ** BigInt(first));
    }
    assert.equal(multiple % ids.prime, 0n);
    assert.ok(multiple / ids.prime < 1000n);
  }
});

test('the counter behind an output of a large prime stays out of reach when it is not small', () => {
  const ids = rootid(createConfig({ bits: 2048 }));
  const result = ids.crack(ids.convert(5n ** 200n), { maxSeconds: 0.4 });
  assert.equal(result.counter, null);
  assert.match(ids.estimate().text, /lives of the universe/);
});
