import assert from 'node:assert/strict';
import test from 'node:test';
import fc from 'fast-check';
import { BASE62, BASE64URL, createConfig, rootid } from '../dist/index.js';

// Property-based tests: whatever the size, the alphabet and the counters, no two counters share an output.
const alphabets = [BASE64URL, BASE62, '0123456789', '0123456789abcdef', 'abcdefghjkmnpqrstuvwxyz23456789', '.-_~!*'];
const shares = fc.array(fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), { minLength: 2, maxLength: 30 });

test('different counters of any config give different outputs', () => {
  fc.assert(
    fc.property(fc.constantFrom(...alphabets), fc.integer({ min: 4, max: 24 }), shares, (alphabet, length, picks) => {
      const ids = rootid(createConfig({ length, alphabet }));
      assert.equal(ids.length, length);
      const counterOf = new Map<string, bigint>();
      for (const pick of picks) {
        const counter = BigInt(Math.floor(pick * 2 ** 52)) % ids.capacity;
        const text = ids.encode(counter);
        assert.equal(text.length, length);
        assert.ok([...text].every((char) => alphabet.includes(char)));
        assert.equal(counterOf.get(text) ?? counter, counter);
        counterOf.set(text, counter);
        const number = ids.convert(counter);
        assert.ok(number >= 2n && number < ids.prime);
        // neighbours never collide either
        if (counter + 1n < ids.capacity) assert.notEqual(ids.convert(counter + 1n), number);
      }
    }),
    { numRuns: 300 }
  );
});

test('crack finds any counter of a small config', () => {
  fc.assert(
    fc.property(fc.constantFrom(...alphabets), fc.integer({ min: 12, max: 30 }), shares, (alphabet, bits, picks) => {
      const ids = rootid({ ...createConfig({ bits }), alphabet });
      for (const pick of picks.slice(0, 4)) {
        const counter = BigInt(Math.floor(pick * 2 ** 52)) % ids.capacity;
        assert.equal(ids.crack(ids.encode(counter)).counter, counter);
      }
    }),
    { numRuns: 150 }
  );
});

test('a damaged config is refused or is another valid config with other outputs', () => {
  const config = createConfig({ length: 5 });
  const good = rootid(config).encode(42);
  const digits = [...'0123456789'];
  fc.assert(
    fc.property(
      fc.constantFrom('prime' as const, 'root' as const),
      fc.nat(),
      fc.constantFrom(...digits),
      (key, position, digit) => {
        const text = String(config[key]);
        const at = position % text.length;
        const damaged = { ...config, [key]: text.slice(0, at) + digit + text.slice(at + 1) };
        if (damaged[key] === text) return;
        try {
          const ids = rootid(damaged);
          assert.ok(ids.capacity <= 42n || ids.encode(42) !== good);
        } catch (error) {
          assert.ok(error instanceof TypeError);
        }
      }
    ),
    { numRuns: 500 }
  );
});
