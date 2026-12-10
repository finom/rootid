// rootid: short IDs that look random and never repeat, made from a plain counter.
//
// The ID of counter n is g^(n + 1) mod p, written in the alphabet. p is a prime and g is a primitive root of p,
// so the powers of g walk through every number from 1 to p - 1 exactly once. The number 1 itself is left out,
// because it would make the ID "AAAAAB".
//
// Going back from an ID to its counter is a discrete logarithm. It is fast here because p is chosen so
// that p - 1 has only small prime factors (the Pohlig-Hellman algorithm with baby-step giant-step).

/** The default alphabet: base64url, safe in links and file names. */
export const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Letters and digits only. */
export const BASE62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export interface ConfigOptions {
  /** How many characters every ID has. Default 6. */
  length?: number;
  /** The characters IDs are written in, each one once. Default {@link BASE64URL}. */
  alphabet?: string;
}

export interface RootId {
  /** The ID of a counter from 0 to `capacity - 1`. The same counter always gives the same ID. */
  encode(counter: number | bigint): string;
  /** The counter of an ID, or `null` when the string is not an ID of this config. */
  decode(id: string): number | null;
  /** Like `decode`, for configs that hold more IDs than `Number.MAX_SAFE_INTEGER`. */
  decodeBigInt(id: string): bigint | null;
  /** How many characters every ID has. */
  readonly length: number;
  /** How many different IDs the config holds. */
  readonly capacity: bigint;
  /** The characters IDs are written in. */
  readonly alphabet: string;
}

const PREFIX = 'rootid1';
// Every prime factor of p - 1 is below this, so decoding needs at most 256 steps per factor.
const SMOOTH_BOUND = 65536;
const MIN_IDS = 256n;
const MAX_LENGTH = 64;

let smallPrimes: number[] | undefined;
const primes = (): number[] => {
  if (!smallPrimes) {
    const composite = new Uint8Array(SMOOTH_BOUND);
    smallPrimes = [];
    for (let n = 2; n < SMOOTH_BOUND; n += 1) {
      if (composite[n]) continue;
      smallPrimes.push(n);
      for (let multiple = n * n; multiple < SMOOTH_BOUND; multiple += n) composite[multiple] = 1;
    }
  }
  return smallPrimes;
};

const powMod = (base: bigint, exponent: bigint, modulus: bigint): bigint => {
  let result = 1n;
  let power = base % modulus;
  for (let e = exponent; e > 0n; e >>= 1n) {
    if (e & 1n) result = (result * power) % modulus;
    power = (power * power) % modulus;
  }
  return result;
};

const invMod = (value: bigint, modulus: bigint): bigint => {
  let [a, b, x, y] = [value % modulus, modulus, 1n, 0n];
  while (b > 0n) {
    const quotient = a / b;
    [a, b] = [b, a - quotient * b];
    [x, y] = [y, x - quotient * y];
  }
  return ((x % modulus) + modulus) % modulus;
};

/** A uniformly random integer from 0 to `limit - 1`. */
const randomBelow = (limit: bigint): bigint => {
  const bits = limit.toString(2).length;
  const bytes = new Uint8Array(Math.ceil(bits / 8));
  const mask = (1n << BigInt(bits)) - 1n;
  for (;;) {
    crypto.getRandomValues(bytes);
    let value = 0n;
    for (const byte of bytes) value = (value << 8n) | BigInt(byte);
    value &= mask;
    if (value < limit) return value;
  }
};

/** Miller-Rabin with random bases. A composite passes with a chance below 4^-32. */
const isProbablePrime = (n: bigint): boolean => {
  if (n < 2n) return false;
  for (const prime of primes()) {
    const q = BigInt(prime);
    if (q * q > n) return true;
    if (n % q === 0n) return false;
  }
  let odd = n - 1n;
  let twos = 0;
  while ((odd & 1n) === 0n) {
    odd >>= 1n;
    twos += 1;
  }
  rounds: for (let round = 0; round < 32; round += 1) {
    let x = powMod(2n + randomBelow(n - 3n), odd, n);
    if (x === 1n || x === n - 1n) continue;
    for (let i = 1; i < twos; i += 1) {
      x = (x * x) % n;
      if (x === n - 1n) continue rounds;
    }
    return false;
  }
  return true;
};

/** The prime factors of `n` with their powers, or `null` when a factor is not below the bound. */
const factorSmooth = (n: bigint): Map<number, number> | null => {
  const factors = new Map<number, number>();
  let rest = n;
  for (const prime of primes()) {
    const q = BigInt(prime);
    if (q * q > rest) break;
    while (rest % q === 0n) {
      rest /= q;
      factors.set(prime, (factors.get(prime) ?? 0) + 1);
    }
  }
  if (rest >= BigInt(SMOOTH_BOUND)) return null;
  if (rest > 1n) factors.set(Number(rest), (factors.get(Number(rest)) ?? 0) + 1);
  return factors;
};

/** True when the powers of `g` reach every number from 1 to p - 1. For a composite `p` this is never true. */
const isPrimitiveRoot = (g: bigint, p: bigint, factors: Map<number, number>): boolean => {
  if (powMod(g, p - 1n, p) !== 1n) return false;
  for (const q of factors.keys()) if (powMod(g, (p - 1n) / BigInt(q), p) === 1n) return false;
  return true;
};

const checkAlphabet = (alphabet: unknown): string => {
  if (typeof alphabet !== 'string' || alphabet.length < 2) {
    throw new TypeError('rootid: the alphabet must be a string of at least 2 characters');
  }
  if (!/^[\x21-\x7e]+$/.test(alphabet)) {
    throw new TypeError('rootid: the alphabet may hold only printable ASCII characters, without spaces');
  }
  if (new Set(alphabet).size !== alphabet.length) {
    throw new TypeError('rootid: every character of the alphabet must be different');
  }
  return alphabet;
};

/**
 * Makes a config: a random prime and one of its primitive roots, as one string.
 * Call it once and store the string. The same config always gives the same IDs.
 */
export const createConfig = ({ length = 6, alphabet = BASE64URL }: ConfigOptions = {}): string => {
  checkAlphabet(alphabet);
  if (!Number.isInteger(length) || length < 1 || length > MAX_LENGTH) {
    throw new RangeError(`rootid: length must be a whole number from 1 to ${MAX_LENGTH}`);
  }
  // IDs are the numbers below top; the prime is taken from its highest eighth.
  const top = BigInt(alphabet.length) ** BigInt(length);
  if (top < MIN_IDS) {
    throw new RangeError(`rootid: ${length} characters of this alphabet give fewer than ${MIN_IDS} IDs; use more`);
  }
  const lowest = top - top / 8n;
  const usable = primes().filter((prime) => BigInt(prime) * 2n < top);

  for (;;) {
    // p - 1 is built as a product of random small primes, so its factors are known and small.
    let product = 2n;
    for (;;) {
      const next = product * BigInt(usable[Number(randomBelow(BigInt(usable.length)))] ?? 2);
      if (next >= top) break;
      product = next;
    }
    // One more prime, the largest that fits, brings the product close to top.
    const room = Number((top - 1n) / product);
    for (let fill = room; fill >= 2; fill -= 1) {
      if (isProbablePrime(BigInt(fill))) {
        product *= BigInt(fill);
        break;
      }
    }
    const p = product + 1n;
    if (p <= lowest || !isProbablePrime(p)) continue;

    const factors = factorSmooth(p - 1n) as Map<number, number>;
    for (;;) {
      const g = 2n + randomBelow(p - 3n);
      if (!isPrimitiveRoot(g, p, factors)) continue;
      const config = `${PREFIX}.${p.toString(36)}.${g.toString(36)}`;
      return alphabet === BASE64URL ? config : `${config}.${alphabet}`;
    }
  }
};

const parseBase36 = (text: string): bigint | null => {
  if (!/^[0-9a-z]{1,400}$/.test(text)) return null;
  let value = 0n;
  for (const char of text) value = value * 36n + BigInt(Number.parseInt(char, 36));
  return value;
};

interface Subgroup {
  /** The prime power q^e that divides p - 1. */
  modulus: bigint;
  q: bigint;
  e: number;
  /** (p - 1) / q^e */
  cofactor: bigint;
  /** The inverse of g^cofactor. */
  inverse: bigint;
  /** Baby steps: gamma^j -> j for j below `steps`, where gamma = g^((p - 1) / q) has order q. */
  baby: Map<bigint, number>;
  steps: number;
  /** gamma^(-steps) */
  giant: bigint;
  /** The Chinese remainder coefficient of this modulus. */
  weight: bigint;
}

/** Reads a config made by {@link createConfig} and returns the encoder and decoder for it. */
export const rootid = (config: string): RootId => {
  const invalid = (why: string) => new TypeError(`rootid: invalid config (${why}). Make one with createConfig()`);
  if (typeof config !== 'string') throw invalid('not a string');
  const [prefix, primeText, rootText, ...alphabetParts] = config.split('.');
  if (prefix !== PREFIX) throw invalid(`it must start with "${PREFIX}."`);
  const p = parseBase36(primeText ?? '');
  const g = parseBase36(rootText ?? '');
  if (p === null || g === null) throw invalid('the prime or the root is not readable');
  const alphabet = alphabetParts.length ? checkAlphabet(alphabetParts.join('.')) : BASE64URL;
  if (p < 5n || g < 2n || g > p - 2n) throw invalid('the prime or the root is out of range');
  const factors = factorSmooth(p - 1n);
  if (!factors) throw invalid('the prime is not of the kind createConfig() makes');
  // A primitive root exists only for a prime, so this one check proves both numbers.
  if (!isPrimitiveRoot(g, p, factors)) throw invalid('the root is not a primitive root of the prime');

  const base = BigInt(alphabet.length);
  let length = 1;
  for (let reach = base; reach < p; reach *= base) length += 1;
  const order = p - 1n;
  const capacity = order - 1n;
  const digitOf = new Map([...alphabet].map((char, index) => [char, BigInt(index)]));

  const subgroups: Subgroup[] = [...factors].map(([prime, e]) => {
    const q = BigInt(prime);
    const modulus = q ** BigInt(e);
    const cofactor = order / modulus;
    const gamma = powMod(g, order / q, p);
    const steps = Math.ceil(Math.sqrt(prime));
    const baby = new Map<bigint, number>();
    for (let j = 0, value = 1n; j < steps; j += 1, value = (value * gamma) % p) baby.set(value, j);
    return {
      modulus,
      q,
      e,
      cofactor,
      inverse: invMod(powMod(g, cofactor, p), p),
      baby,
      steps,
      giant: invMod(powMod(gamma, BigInt(steps), p), p),
      weight: cofactor * invMod(cofactor, modulus),
    };
  });

  /** The discrete logarithm of `value` to the base g: Pohlig-Hellman. */
  const logarithm = (value: bigint): bigint => {
    let sum = 0n;
    for (const { modulus, q, e, cofactor, inverse, baby, steps, giant, weight } of subgroups) {
      // The answer modulo q^e, found one base-q digit at a time.
      let rest = powMod(value, cofactor, p);
      let partial = 0n;
      let place = 1n;
      for (let digit = 0; digit < e; digit += 1) {
        let probe = powMod(rest, modulus / (place * q), p);
        let found = -1;
        for (let i = 0; i <= steps; i += 1) {
          const j = baby.get(probe);
          if (j !== undefined) {
            found = i * steps + j;
            break;
          }
          probe = (probe * giant) % p;
        }
        if (found < 0) throw new Error('rootid: internal error, no logarithm found');
        partial += BigInt(found) * place;
        rest = (rest * powMod(inverse, BigInt(found) * place, p)) % p;
        place *= q;
      }
      sum += partial * weight;
    }
    return sum % order;
  };

  const decodeBigInt = (id: string): bigint | null => {
    if (typeof id !== 'string' || id.length !== length) return null;
    let value = 0n;
    for (const char of id) {
      const digit = digitOf.get(char);
      if (digit === undefined) return null;
      value = value * base + digit;
    }
    // 0 and 1 are not IDs: no power of g is 0, and 1 is the power that is left out.
    return value < 2n || value >= p ? null : logarithm(value) - 1n;
  };

  return {
    encode(counter) {
      if (typeof counter === 'number' ? !Number.isSafeInteger(counter) : typeof counter !== 'bigint') {
        throw new TypeError('rootid: the counter must be a whole number or a bigint');
      }
      const n = BigInt(counter);
      if (n < 0n || n >= capacity) {
        throw new RangeError(
          `rootid: the counter must be from 0 to ${capacity - 1n}; this config holds ${capacity} IDs`
        );
      }
      let value = powMod(g, n + 1n, p);
      let id = '';
      for (let i = 0; i < length; i += 1) {
        id = alphabet[Number(value % base)] + id;
        value /= base;
      }
      return id;
    },
    decode(id) {
      const counter = decodeBigInt(id);
      if (counter === null) return null;
      if (counter > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new RangeError('rootid: this counter does not fit a number; use decodeBigInt()');
      }
      return Number(counter);
    },
    decodeBigInt,
    length,
    capacity,
    alphabet,
  };
};
