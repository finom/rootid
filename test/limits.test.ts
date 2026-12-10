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

test('the counter behind a large output stays out of reach', () => {
  const ids = rootid(createConfig({ bits: 2048 }));
  assert.equal(ids.crack(ids.convert(5n ** 200n), { maxSeconds: 0.3 }).counter, null);
  assert.match(ids.estimate().text, /lives of the universe/);
});
