import assert from 'node:assert/strict';
import test from 'node:test';
import { createConfig, rootid } from '../dist/index.js';

// Brute force, with plain numbers and no shared code: the library must agree with it everywhere.
const LIMIT = 3000;

const isPrime = (n: number) => {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d += 1) if (n % d === 0) return false;
  return true;
};
const isStrongPrime = (n: number) => n >= 7 && isPrime(n) && isPrime((n - 1) / 2);

/** How many steps the powers of g take to come back to 1 modulo n; 0 when they never do. */
const orderOf = (g: number, n: number) => {
  let power = g % n;
  for (let steps = 1; steps < n; steps += 1) {
    if (power === 1) return steps;
    power = (power * g) % n;
  }
  return 0;
};

const accepts = (prime: number, root: number) => {
  try {
    rootid({ prime: String(prime), root: String(root) });
    return true;
  } catch (error) {
    assert.ok(error instanceof TypeError);
    return false;
  }
};

test(`for every strong prime below ${LIMIT}, rootid accepts a root exactly when its powers reach every number`, () => {
  let primes = 0;
  let roots = 0;
  for (let p = 7; p < LIMIT; p += 1) {
    if (!isStrongPrime(p)) continue;
    primes += 1;
    for (let g = 0; g <= p + 1; g += 1) {
      const real = g >= 2 && g <= p - 2 && orderOf(g, p) === p - 1;
      assert.equal(accepts(p, g), real, `prime ${p}, root ${g}`);
      if (real) roots += 1;
    }
  }
  // 7, 11, 23, 47, ... and a strong prime 2q + 1 has q - 1 primitive roots
  assert.ok(primes > 40);
  assert.ok(roots > 20000);
});

test(`every number below ${LIMIT} that is not a strong prime is refused, whatever the root`, () => {
  for (let n = 0; n < LIMIT; n += 1) {
    if (isStrongPrime(n)) continue;
    for (const g of [2, 3, 5, 6, 7, 10, n - 2, n - 1, Math.floor(n / 2), Math.floor(n / 3)]) {
      if (g >= 0) assert.equal(accepts(n, g), false, `number ${n}, root ${g}`);
    }
  }
});

test('every root of every strong prime below 400 gives each number from 2 to p - 1 exactly once', () => {
  for (let p = 7; p < 400; p += 1) {
    if (!isStrongPrime(p)) continue;
    for (let g = 2; g <= p - 2; g += 1) {
      if (orderOf(g, p) !== p - 1) continue;
      const ids = rootid({ prime: String(p), root: String(g) });
      assert.equal(ids.capacity, BigInt(p - 2));
      const seen = new Set<bigint>();
      for (let counter = 0; counter < p - 2; counter += 1) seen.add(ids.convert(counter));
      assert.equal(seen.size, p - 2, `prime ${p}, root ${g}`);
      assert.ok(!seen.has(0n) && !seen.has(1n) && !seen.has(BigInt(p)));
      assert.throws(() => ids.convert(p - 2), RangeError);
    }
  }
});

test('crack finds the counter of every output, for every root of every strong prime below 200', () => {
  for (let p = 7; p < 200; p += 1) {
    if (!isStrongPrime(p)) continue;
    for (let g = 2; g <= p - 2; g += 1) {
      if (orderOf(g, p) !== p - 1) continue;
      const ids = rootid({ prime: String(p), root: String(g) });
      for (let counter = 0; counter < p - 2; counter += 1) {
        assert.equal(
          ids.crack(ids.convert(counter)).counter,
          BigInt(counter),
          `prime ${p}, root ${g}, counter ${counter}`
        );
        assert.equal(ids.crack(ids.encode(counter)).counter, BigInt(counter));
      }
    }
  }
});

test('numbers that fool weaker prime tests are refused', () => {
  // Carmichael numbers, strong pseudoprimes to several bases, and primes whose half is one of them
  const fakes = [
    561n,
    1105n,
    1729n,
    2047n,
    3215031751n,
    341550071728321n,
    3825123056546413051n,
    318665857834031151167461n,
  ];
  for (const fake of fakes) {
    for (const root of [2n, 3n, 5n, 7n, fake - 2n]) {
      assert.throws(() => rootid({ prime: fake, root }), TypeError, `${fake}`);
      assert.throws(() => rootid({ prime: 2n * fake + 1n, root }), TypeError, `2 * ${fake} + 1`);
    }
  }
});

test('a pair built on a fake prime is refused every time', () => {
  // q = 401087 * 2807603 * 5214119 passes a random prime test once in 4 tries, p = 2q + 1 is prime,
  // and the root has order 2 * 401087, so its outputs would repeat every 802174 counters
  for (let attempt = 0; attempt < 5000; attempt += 1) {
    assert.throws(() => rootid({ prime: '11743166486348649719', root: '10584097405461203096' }), TypeError);
  }
});

test('in a narrow range every strong prime is as likely as any other', () => {
  // 8 bits hold three strong primes: 167, 179 and 227
  const seen = new Map<string, number>();
  for (let run = 0; run < 3000; run += 1) {
    const prime = String(createConfig({ bits: 8 }).prime);
    seen.set(prime, (seen.get(prime) ?? 0) + 1);
  }
  assert.deepEqual([...seen.keys()].sort(), ['167', '179', '227']);
  for (const count of seen.values()) assert.ok(count > 850 && count < 1150, `${count}`);
});
