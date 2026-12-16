/** Generates a MongoDB ObjectId-compatible 24-char hex string (4-byte timestamp + 8 random bytes). */
export function objectId(date = new Date(), rand = Math.random) {
  const ts = Math.floor(date.getTime() / 1000)
    .toString(16)
    .padStart(8, '0');
  let rest = '';
  for (let i = 0; i < 16; i++) rest += Math.floor(rand() * 16).toString(16);
  return ts + rest;
}

/** Deterministic PRNG used to build a stable seed dataset. */
export function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
