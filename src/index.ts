// rootid: a number in, another number out, and no two inputs give the same output.
//
// The output of counter n is g^(n + 1) mod p. p is a prime and g is a primitive root of p, so the powers
// of g walk through every number from 1 to p - 1 exactly once. The number 1 itself is left out.
//
// Going back from an output to its counter is the discrete logarithm problem. p is always a strong prime,
// p = 2q + 1 with q prime, so no shortcut through the factors of p - 1 exists, and the way back gets slower
// as p grows.

import { STANDARD_PRIMES } from './standard-primes.js';

/** The default alphabet: base64url, safe in links and file names. */
export const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Letters and digits only. */
export const BASE62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** The two numbers everything is made from. Make them once with {@link createConfig} and store them. */
export interface Config {
  /** A strong prime p, in decimal: (p - 1) / 2 is a prime too. */
  prime: string | bigint;
  /** A primitive root of the prime, in decimal. */
  root: string | bigint;
  /** The characters `encode` writes in, each one once. Default {@link BASE64URL}. */
  alphabet?: string;
}

export interface ConfigOptions {
  /** The size as text: how many characters `encode` gives. Default 6. */
  length?: number;
  /** The size as a number: how many bits the prime has. Use this or `length`, not both. */
  bits?: number;
  /** The characters `encode` writes in, each one once. Default {@link BASE64URL}. */
  alphabet?: string;
}

export interface CrackResult {
  /** The counter that gives the output, or `null` when the time ran out. */
  counter: bigint | null;
  /** `counting`: found by trying the counters 0, 1, 2... `search`: found by Pollard's rho. */
  method: 'counting' | 'search';
  /** How many steps were made. */
  steps: number;
  seconds: number;
}

export interface Estimate {
  /** `search`: Pollard's rho, the method `crack` runs. `sieve`: the number field sieve, for large primes. */
  method: 'search' | 'sieve';
  /** Time on one core of this computer. `Infinity` when the number does not fit. */
  seconds: number;
  /** The same in words, for example "3 minutes" or "150,000 lives of the universe". */
  text: string;
}

export interface RootId {
  /** The output of a counter from 0 to `capacity - 1`, as a number from 2 to `prime - 1`. */
  convert(counter: number | bigint): bigint;
  /** The same output written in the alphabet, always `length` characters. */
  encode(counter: number | bigint): string;
  /**
   * Tries to find the counter of an output, the way an attacker who has the prime and the root would:
   * first the counters 0, 1, 2... up to a million, then a search. Stops after `maxSeconds` (default 10).
   */
  crack(output: string | bigint, options?: { maxSeconds?: number }): CrackResult;
  /** How long the search for a counter anywhere in the range would take. A rough figure. */
  estimate(): Estimate;
  /** How many characters `encode` gives. */
  readonly length: number;
  /** How many different outputs there are: `prime - 2`. */
  readonly capacity: bigint;
  /** How many bits the prime has. */
  readonly bits: number;
  readonly alphabet: string;
  readonly prime: bigint;
  readonly root: bigint;
}

// A strong prime above this size takes too long to find. 3072 and 4096 bits have standard primes.
const MAX_GENERATED_BITS = 2048;
const MAX_BITS = 4096;
const MIN_BITS = 8;

let smallPrimes: number[] | undefined;
const primes = (): number[] => {
  if (!smallPrimes) {
    const limit = 65536;
    const composite = new Uint8Array(limit);
    smallPrimes = [];
    for (let n = 2; n < limit; n += 1) {
      if (composite[n]) continue;
      smallPrimes.push(n);
      for (let multiple = n * n; multiple < limit; multiple += n) composite[multiple] = 1;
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
  let [a, b, x, y] = [((value % modulus) + modulus) % modulus, modulus, 1n, 0n];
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

// With these 13 bases Miller-Rabin is exact for every number below EXACT_BELOW (Sorenson and Webster, 2015).
const FIXED_BASES = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n, 41n];
const EXACT_BELOW = 3317044064679887385961981n;

/**
 * Trial division, then Miller-Rabin. Exact for every number below 3.3 * 10^24, which covers primes of up to
 * 13 characters. Above that, `rounds` random bases follow, and a composite passes with a chance below 4^-rounds.
 */
const isProbablePrime = (n: bigint, rounds: number): boolean => {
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
  const passes = (base: bigint): boolean => {
    let x = powMod(base, odd, n);
    if (x === 1n || x === n - 1n) return true;
    for (let i = 1; i < twos; i += 1) {
      x = (x * x) % n;
      if (x === n - 1n) return true;
    }
    return false;
  };
  if (!FIXED_BASES.every(passes)) return false;
  if (n < EXACT_BELOW) return true;
  for (let round = 0; round < rounds; round += 1) if (!passes(2n + randomBelow(n - 3n))) return false;
  return true;
};

const gcd = (a: bigint, b: bigint): bigint => {
  let [x, y] = [a < 0n ? -a : a, b < 0n ? -b : b];
  while (y > 0n) [x, y] = [y, x % y];
  return x;
};

/** True when q and 2q + 1 are both prime. Cheap checks come first, because nearly every q fails. */
const makesStrongPrime = (q: bigint): boolean => {
  if (q < 3n) return false;
  const p = 2n * q + 1n;
  for (let i = 0; i < 300; i += 1) {
    const small = BigInt(primes()[i] ?? 2);
    if (small * small > q) break;
    if (q % small === 0n || p % small === 0n) return false;
  }
  const quick = (n: bigint) => powMod(2n, n - 1n, n) === 1n;
  return quick(q) && quick(p) && isProbablePrime(q, 32) && isProbablePrime(p, 32);
};

/** A random strong prime p with low <= p < high, each one as likely as any other. */
const findStrongPrime = (low: bigint, high: bigint): bigint => {
  const first = low / 2n; // the smallest q with 2q + 1 >= low
  const candidates = (high - 2n) / 2n - first + 1n; // q runs up to the largest one with 2q + 1 < high
  if (candidates >= 65536n) {
    for (;;) {
      const q = first + randomBelow(candidates);
      if (makesStrongPrime(q)) return 2n * q + 1n;
    }
  }
  // A narrow range may hold no strong prime at all, so all of them are listed and one is drawn.
  const found: bigint[] = [];
  for (let q = first; q < first + candidates; q += 1n) if (makesStrongPrime(q)) found.push(2n * q + 1n);
  const pick = found[Number(randomBelow(BigInt(Math.max(found.length, 1))))];
  if (pick === undefined) {
    throw new RangeError('rootid: there is no strong prime of this size; use a longer length or more bits');
  }
  return pick;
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
 * Makes the two numbers: a random strong prime and a random primitive root of it.
 * Call it once and store the result. The same config always gives the same outputs.
 *
 * For 2048, 3072 and 4096 bits the prime is the standard one of RFC 3526 and only the root is random.
 */
export const createConfig = ({ length, bits, alphabet = BASE64URL }: ConfigOptions = {}): Config => {
  checkAlphabet(alphabet);
  if (length !== undefined && bits !== undefined) throw new TypeError('rootid: pass length or bits, not both');
  let p: bigint;
  if (bits !== undefined) {
    if (!Number.isInteger(bits) || bits < MIN_BITS || bits > MAX_BITS) {
      throw new RangeError(`rootid: bits must be a whole number from ${MIN_BITS} to ${MAX_BITS}`);
    }
    const standard = STANDARD_PRIMES.get(bits);
    if (!standard && bits > MAX_GENERATED_BITS) {
      throw new RangeError(
        `rootid: above ${MAX_GENERATED_BITS} bits only 3072 and 4096 are offered; or pass your own numbers to rootid()`
      );
    }
    p = standard ?? findStrongPrime(1n << BigInt(bits - 1), 1n << BigInt(bits));
  } else {
    const size = length ?? 6;
    if (!Number.isInteger(size) || size < 1 || size > MAX_GENERATED_BITS) {
      throw new RangeError(`rootid: length must be a whole number from 1 to ${MAX_GENERATED_BITS}`);
    }
    // The outputs are the numbers below top; the prime is taken from its highest eighth.
    const top = BigInt(alphabet.length) ** BigInt(size);
    if (top.toString(2).length - 1 > MAX_GENERATED_BITS) {
      throw new RangeError(
        `rootid: this length needs a prime above ${MAX_GENERATED_BITS} bits; use bits: 3072 or 4096, or pass your own numbers to rootid()`
      );
    }
    p = findStrongPrime(top - top / 8n + 1n, top);
  }
  // Half of all numbers are primitive roots of a strong prime: those whose power q is -1.
  const q = (p - 1n) / 2n;
  for (;;) {
    const g = 2n + randomBelow(p - 3n);
    if (powMod(g, q, p) !== p - 1n) continue;
    const config = { prime: p.toString(), root: g.toString() };
    return alphabet === BASE64URL ? config : { ...config, alphabet };
  }
};

const parseNumber = (value: unknown): bigint | null => {
  if (typeof value === 'bigint') return value;
  return typeof value === 'string' && /^[0-9]{1,3000}$/.test(value) ? BigInt(value) : null;
};

/** The natural logarithm of a positive bigint of any size. */
const ln = (value: bigint): number => {
  const shift = Math.max(0, value.toString(2).length - 52);
  return Math.log(Number(value >> BigInt(shift))) + shift * Math.LN2;
};

const UNIVERSE_YEARS = 13.8e9;
const YEAR_SECONDS = 31_557_600;
// The largest discrete logarithm computed for a well-chosen prime: 240 digits, about 3,200 core-years (2019).
const RECORD_LN_PRIME = 239 * Math.LN10 + Math.log(1.2462);
const RECORD_LN_SECONDS = Math.log(3200 * YEAR_SECONDS);
const sieveExponent = (lnPrime: number) => 1.923 * Math.cbrt(lnPrime) * Math.log(lnPrime) ** (2 / 3);

const amount = (n: number, one: string, many: string) => {
  // two significant digits: these are rough figures
  const rounded = Number(n.toPrecision(2));
  return `${rounded.toLocaleString('en-US')} ${rounded === 1 ? one : many}`;
};

const inWords = (lnSeconds: number): string => {
  const log10Lives = (lnSeconds - Math.log(YEAR_SECONDS * UNIVERSE_YEARS)) / Math.LN10;
  if (log10Lives >= 9) return `10^${Math.round(log10Lives)} lives of the universe`;
  if (log10Lives >= 0) return amount(10 ** log10Lives, 'life of the universe', 'lives of the universe');
  const seconds = Math.exp(lnSeconds);
  if (seconds < 1) return 'under a second';
  if (seconds < 120) return amount(seconds, 'second', 'seconds');
  if (seconds < 7200) return amount(seconds / 60, 'minute', 'minutes');
  if (seconds < 172_800) return amount(seconds / 3600, 'hour', 'hours');
  if (seconds < 2 * YEAR_SECONDS) return amount(seconds / 86_400, 'day', 'days');
  return amount(seconds / YEAR_SECONDS, 'year', 'years');
};

/** Checks a config and returns the converter for it. */
export const rootid = (config: Config): RootId => {
  const invalid = (why: string) => new TypeError(`rootid: invalid config: ${why}`);
  if (typeof config !== 'object' || config === null) throw invalid('it must be an object { prime, root }');
  const p = parseNumber(config.prime);
  const g = parseNumber(config.root);
  if (p === null || g === null) throw invalid('prime and root must be whole numbers, as decimal strings or bigints');
  const alphabet = config.alphabet === undefined ? BASE64URL : checkAlphabet(config.alphabet);
  if (p < 7n || (p & 1n) === 0n) throw invalid('the prime is too small or even');
  const q = (p - 1n) / 2n;
  // The standard primes are known to be strong; any other pair of numbers is tested.
  const notStrong = () => invalid('the prime must be a strong prime: p and (p - 1) / 2 are both prime');
  if (![...STANDARD_PRIMES.values()].includes(p) && !(isProbablePrime(q, 32) && isProbablePrime(p, 32))) {
    throw notStrong();
  }
  if (g < 2n || g > p - 2n || powMod(g, q, p) !== p - 1n) {
    throw invalid('the root is not a primitive root of the prime, so outputs would repeat');
  }
  // With q prime, a root whose power q is -1 and whose square minus 1 shares no factor with p proves that
  // p is prime (Pocklington), so p does not rest on a random test.
  if (gcd(g * g - 1n, p) !== 1n) throw notStrong();

  const base = BigInt(alphabet.length);
  let length = 1;
  for (let reach = base; reach < p; reach *= base) length += 1;
  const capacity = p - 2n;
  const digitOf = new Map([...alphabet].map((char, index) => [char, BigInt(index)]));

  const convert = (counter: number | bigint): bigint => {
    if (typeof counter === 'number' ? !Number.isSafeInteger(counter) : typeof counter !== 'bigint') {
      throw new TypeError('rootid: the counter must be a whole number or a bigint');
    }
    const n = BigInt(counter);
    if (n < 0n || n >= capacity) {
      throw new RangeError(
        `rootid: the counter must be from 0 to ${capacity - 1n}; this config has ${capacity} outputs`
      );
    }
    return powMod(g, n + 1n, p);
  };

  const toNumber = (output: string | bigint): bigint => {
    const notOutput = () => new RangeError('rootid: this is not an output of this config');
    let value = 0n;
    if (typeof output === 'bigint') {
      value = output;
    } else if (typeof output === 'string') {
      if (output.length !== length) throw notOutput();
      for (const char of output) {
        const digit = digitOf.get(char);
        if (digit === undefined) throw notOutput();
        value = value * base + digit;
      }
    } else {
      throw new TypeError('rootid: an output is a string from encode() or a bigint from convert()');
    }
    if (value < 2n || value >= p) throw notOutput();
    return value;
  };

  // Every output is g^e with e from 1 to 2q - 1. The lowest bit of e shows in y^q; the rest is a
  // logarithm in the group of order q that g^2 makes.
  const square = (g * g) % p;
  const inverseRoot = invMod(g, p);
  type State = [x: bigint, a: bigint, c: bigint];
  // Pollard's rho: x = square^a * target^c walks until it meets itself.
  const walk =
    (target: bigint) =>
    ([x, a, c]: State): State => {
      const kind = x % 3n;
      if (kind === 0n) return [(x * square) % p, (a + 1n) % q, c];
      if (kind === 1n) return [(x * target) % p, a, (c + 1n) % q];
      return [(x * x) % p, (2n * a) % q, (2n * c) % q];
    };

  const COUNTING_LIMIT = 2 ** 20;

  /** The search for the counter of y. `counting` adds the cheap first try: the counters 0, 1, 2... */
  const attack = (y: bigint, maxSeconds: number, counting: boolean): CrackResult => {
    const started = performance.now();
    const elapsed = () => (performance.now() - started) / 1000;
    let steps = 0;
    if (counting) {
      // A counter from a database is small, and small counters need no cleverness.
      for (let power = g; steps < COUNTING_LIMIT; power = (power * g) % p) {
        if (power === y) return { counter: BigInt(steps), method: 'counting', steps, seconds: elapsed() };
        steps += 1;
        if ((steps & 4095) === 0 && elapsed() > maxSeconds / 4) break;
      }
    }

    const odd = powMod(y, q, p) === 1n ? 0n : 1n;
    const target = odd ? (y * inverseRoot) % p : y;
    const done = (half: bigint | null): CrackResult => ({
      counter: half === null ? null : 2n * half + odd - 1n,
      method: 'search',
      steps,
      seconds: elapsed(),
    });
    if (target === 1n) return done(0n);

    if (q < 4096n) {
      // A group this small is simply walked through.
      for (let half = 0n, power = 1n; ; half += 1n, power = (power * square) % p) {
        if (power === target) return done(half);
        steps += 1;
      }
    }

    const step = walk(target);
    for (;;) {
      const [a0, c0] = [randomBelow(q), randomBelow(q)];
      let slow: State = [(powMod(square, a0, p) * powMod(target, c0, p)) % p, a0, c0];
      let fast = slow;
      do {
        slow = step(slow);
        fast = step(step(fast));
        steps += 1;
        if ((steps & 4095) === 0 && elapsed() > maxSeconds) return done(null);
      } while (slow[0] !== fast[0]);
      const difference = (((fast[2] - slow[2]) % q) + q) % q;
      if (difference === 0n) continue; // a useless meeting; walk again from another start
      const half = (((((slow[1] - fast[1]) % q) + q) % q) * invMod(difference, q)) % q;
      if (powMod(square, half, p) === target) return done(half);
    }
  };

  const crack = (output: string | bigint, { maxSeconds = 10 }: { maxSeconds?: number } = {}): CrackResult =>
    attack(toNumber(output), maxSeconds, true);

  const estimate = (): Estimate => {
    // The speed of this computer: the search itself runs on random outputs for a moment. The first runs
    // only warm the engine up and are not counted.
    let [steps, seconds, finished] = [0, 0, 0];
    const started = performance.now();
    for (let now = started; now - started < 60 || steps === 0; now = performance.now()) {
      const run = attack(2n + randomBelow(p - 3n), 0.01, false);
      if (now - started < 30) continue;
      steps += run.steps;
      seconds += run.seconds;
      if (run.counter !== null) finished += 1;
    }
    // A small prime is cracked several times within that moment, and the mean time is the answer.
    // For a larger one the search needs about 1.4 * sqrt(q) steps (measured over many runs).
    const lnSearch =
      finished >= 3
        ? Math.log(Math.max(seconds, 1e-9) / finished)
        : Math.log(1.4) + ln(q) / 2 + Math.log(seconds / Math.max(steps, 1));
    // The sieve is scaled from the record. Far below the record the formula says seconds, which no real run
    // reaches, so an hour stands in for every such size: "an hour or less".
    const scaled = RECORD_LN_SECONDS + sieveExponent(ln(p)) - sieveExponent(RECORD_LN_PRIME);
    const lnSieve = Math.max(Math.log(3600), scaled);
    if (lnSearch <= lnSieve) return { method: 'search', seconds: Math.exp(lnSearch), text: inWords(lnSearch) };
    return {
      method: 'sieve',
      seconds: Math.exp(lnSieve),
      text: scaled < lnSieve ? 'an hour or less' : inWords(lnSieve),
    };
  };

  return {
    convert,
    encode(counter) {
      let value = convert(counter);
      let text = '';
      for (let i = 0; i < length; i += 1) {
        text = alphabet[Number(value % base)] + text;
        value /= base;
      }
      return text;
    },
    crack,
    estimate,
    length,
    capacity,
    bits: p.toString(2).length,
    alphabet,
    prime: p,
    root: g,
  };
};
