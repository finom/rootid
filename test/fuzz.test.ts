import assert from 'node:assert/strict';
import test from 'node:test';
import fc from 'fast-check';
import { BASE62, BASE64URL, createConfig, rootid } from '../dist/index.js';

// Property-based tests: for any size, alphabet and counter, decode(encode(counter)) is the counter.
const alphabets = [BASE64URL, BASE62, '0123456789', '0123456789abcdef', 'abcdefghjkmnpqrstuvwxyz23456789', '.-_~!*'];

test('any counter of any config comes back from its ID', () => {
  fc.assert(
    fc.property(
      fc.constantFrom(...alphabets),
      fc.integer({ min: 4, max: 24 }),
      fc.array(fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), { minLength: 1, maxLength: 20 }),
      (alphabet, length, picks) => {
        const ids = rootid(createConfig({ length, alphabet }));
        assert.equal(ids.length, length);
        const seen = new Map<string, bigint>();
        for (const pick of picks) {
          const counter = BigInt(Math.floor(pick * 2 ** 52)) % ids.capacity;
          const id = ids.encode(counter);
          assert.equal(id.length, length);
          assert.ok([...id].every((char) => alphabet.includes(char)));
          assert.equal(ids.decodeBigInt(id), counter);
          assert.equal(seen.get(id) ?? counter, counter);
          seen.set(id, counter);
        }
      }
    ),
    { numRuns: 300 }
  );
});

test('any string is either refused or decodes to a counter that encodes back to it', () => {
  const ids = rootid(createConfig({ length: 4 }));
  fc.assert(
    fc.property(
      fc.oneof(fc.string(), fc.string({ unit: fc.constantFrom(...BASE64URL), minLength: 4, maxLength: 4 })),
      (text) => {
        const counter = ids.decode(text);
        if (counter !== null) assert.equal(ids.encode(counter), text);
      }
    ),
    { numRuns: 2000 }
  );
});

test('rootid never accepts a damaged config silently', () => {
  const config = createConfig({ length: 5 });
  const good = rootid(config).encode(42);
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: config.length - 1 }),
      fc.constantFrom(...'0123456789abcdefghijklmnopqrstuvwxyz.'),
      (at, char) => {
        const damaged = config.slice(0, at) + char + config.slice(at + 1);
        if (damaged === config) return;
        try {
          // A damaged config that still passes the proof is another valid config: it must give other IDs.
          const ids = rootid(damaged);
          assert.ok(ids.capacity < 42n || ids.encode(42) !== good);
        } catch (error) {
          assert.ok(error instanceof TypeError);
        }
      }
    ),
    { numRuns: 500 }
  );
});
