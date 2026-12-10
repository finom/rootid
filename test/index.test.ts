import assert from 'node:assert/strict';
import test from 'node:test';
import { BASE62, BASE64URL, createConfig, rootid } from '../dist/index.js';

const FIXED = 'rootid1.ue9jy5b.ax09gbw';

test('a stored config keeps giving the same IDs', () => {
  const ids = rootid(FIXED);
  assert.equal(ids.length, 6);
  assert.equal(ids.capacity, 66166043805n);
  assert.equal(ids.alphabet, BASE64URL);
  assert.deepEqual(
    [0, 1, 2, 3, 1000000].map((counter) => ids.encode(counter)),
    ['WIbH7s', 'jHgHWI', 'xw5R2d', 'fNIxFO', '7KDmr7']
  );
  assert.equal(ids.decode('7KDmr7'), 1000000);
  assert.equal(ids.encode(1000000n), '7KDmr7');
});

test('a config with its own alphabet carries the alphabet', () => {
  const ids = rootid(`rootid1.f58j1z.97ig0d.${BASE62}`);
  assert.equal(ids.alphabet, BASE62);
  assert.equal(ids.length, 5);
  assert.deepEqual(
    [0, 1, 2, 3].map((counter) => ids.encode(counter)),
    ['lqUmJ', 't52F1', '4ACHv', 'B63rf']
  );
});

test('every counter of a small config gets its own ID, and every ID decodes back', () => {
  for (const options of [{ length: 2 }, { length: 3, alphabet: '0123456789' }, { length: 2, alphabet: BASE62 }]) {
    const ids = rootid(createConfig(options));
    const alphabet = options.alphabet ?? BASE64URL;
    const seen = new Set<string>();
    for (let counter = 0; counter < Number(ids.capacity); counter += 1) {
      const id = ids.encode(counter);
      assert.equal(id.length, options.length);
      assert.ok([...id].every((char) => alphabet.includes(char)));
      assert.equal(ids.decode(id), counter);
      seen.add(id);
    }
    assert.equal(seen.size, Number(ids.capacity));
  }
});

test('every string of the right length is either an ID with a counter or not an ID', () => {
  const ids = rootid(createConfig({ length: 2, alphabet: BASE62 }));
  let valid = 0;
  for (const first of BASE62) {
    for (const second of BASE62) {
      const counter = ids.decode(first + second);
      if (counter === null) continue;
      valid += 1;
      assert.equal(ids.encode(counter), first + second);
    }
  }
  assert.equal(valid, Number(ids.capacity));
});

test('the prime is taken from the highest eighth of the range, for every length', () => {
  for (let length = 2; length <= 24; length += 1) {
    const ids = rootid(createConfig({ length }));
    const top = 64n ** BigInt(length);
    assert.equal(ids.length, length);
    assert.ok(ids.capacity > top - top / 8n - 2n && ids.capacity < top);
  }
});

test('two configs of the same size give different IDs', () => {
  const [a, b] = [rootid(createConfig()), rootid(createConfig())];
  assert.equal(a.length, 6);
  assert.notDeepEqual(
    [1, 2, 3, 4].map((counter) => a.encode(counter)),
    [1, 2, 3, 4].map((counter) => b.encode(counter))
  );
});

test('the first IDs do not show the counter', () => {
  const ids = rootid(FIXED);
  const first = Array.from({ length: 200 }, (_, counter) => ids.encode(counter));
  assert.equal(new Set(first).size, 200);
  // no ID is the plain number: such an ID would start with zeros, written as "A"
  assert.ok(first.every((id) => !id.startsWith('AAA')));
});

test('counters above the safe range of numbers go through bigint', () => {
  const ids = rootid(createConfig({ length: 12 }));
  const counter = 2n ** 60n + 12345n;
  const id = ids.encode(counter);
  assert.equal(id.length, 12);
  assert.equal(ids.decodeBigInt(id), counter);
  assert.throws(() => ids.decode(id), RangeError);
  assert.equal(ids.decode(ids.encode(7)), 7);
  const last = ids.capacity - 1n;
  assert.equal(ids.decodeBigInt(ids.encode(last)), last);
});

test('encode refuses what is not a counter of the config', () => {
  const ids = rootid(FIXED);
  assert.throws(() => ids.encode(-1), RangeError);
  assert.throws(() => ids.encode(ids.capacity), RangeError);
  assert.throws(() => ids.encode(1.5), TypeError);
  assert.throws(() => ids.encode(Number.NaN), TypeError);
  assert.throws(() => ids.encode(2 ** 60), TypeError);
  assert.throws(() => ids.encode('1' as never), TypeError);
  assert.equal(ids.decode(ids.encode(ids.capacity - 1n)), Number(ids.capacity) - 1);
});

test('decode gives null for strings that are not IDs', () => {
  const ids = rootid(FIXED);
  assert.equal(ids.decode(''), null);
  assert.equal(ids.decode('WIbH7'), null);
  assert.equal(ids.decode('WIbH7ss'), null);
  assert.equal(ids.decode('WIbH7!'), null);
  assert.equal(ids.decode('WIbH7é'), null);
  assert.equal(ids.decode('AAAAAA'), null); // 0
  assert.equal(ids.decode('AAAAAB'), null); // 1, the power that is left out
  assert.equal(ids.decode('______'), null); // above the prime
  assert.equal(ids.decode(123456 as never), null);
  assert.equal(ids.decodeBigInt('nope'), null);
});

test('rootid refuses a config it cannot prove', () => {
  const bad = (config: unknown) => assert.throws(() => rootid(config as string), TypeError);
  bad(undefined);
  bad('');
  bad('rootid1');
  bad('rootid2.sd.a');
  bad('rootid1.SD.a');
  bad('rootid1.sd.');
  bad('rootid1.sf.2'); // 1023 = 3 * 11 * 31, not a prime
  bad('rootid1.sd.2s'); // 100 = 10^2 is not a primitive root of 1021
  bad('rootid1.sd.1'); // the root is out of range
  bad('rootid1.sd.sc'); // 1020 = p - 1 is out of range
  bad('rootid1.jnyn.2'); // 917519 = 14 * 65537 + 1 is a prime, but p - 1 has the factor 65537
  bad('rootid1.sd.a.aab'); // a character twice
  bad('rootid1.sd.a.a b c'); // a space
  bad('rootid1.sd.a.x'); // one character
  // the same numbers with nothing wrong
  assert.equal(rootid('rootid1.sd.a').decode(rootid('rootid1.sd.a').encode(5)), 5);
  assert.equal(rootid('rootid1.sd.a.01').length, 10);
  assert.equal(rootid('rootid1.sd.a.a.b').alphabet, 'a.b');
});

test('createConfig refuses sizes and alphabets it cannot use', () => {
  assert.throws(() => createConfig({ length: 0 }), RangeError);
  assert.throws(() => createConfig({ length: 2.5 }), RangeError);
  assert.throws(() => createConfig({ length: 65 }), RangeError);
  assert.throws(() => createConfig({ length: 1 }), RangeError); // 64 IDs
  assert.throws(() => createConfig({ length: 2, alphabet: '0123456789' }), RangeError); // 100 IDs
  assert.throws(() => createConfig({ alphabet: 'abca' }), TypeError);
  assert.throws(() => createConfig({ alphabet: 'a' }), TypeError);
  assert.throws(() => createConfig({ alphabet: 'ab cd' }), TypeError);
  assert.throws(() => createConfig({ alphabet: 'abcé' }), TypeError);
  assert.throws(() => createConfig({ alphabet: 42 as never }), TypeError);
  assert.equal(rootid(createConfig({ length: 64 })).length, 64);
  assert.equal(rootid(createConfig({ length: 8, alphabet: '01' })).length, 8);
});
