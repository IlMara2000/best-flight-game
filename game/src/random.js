// A small seeded random number generator (mulberry32): the same seed gives the same game,
// which is what makes the screenshot scenes repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Gaussian random using Box-Muller transform
export function createGaussian(random) {
  let spare = null;
  return function gaussian() {
    if (spare !== null) {
      const val = spare;
      spare = null;
      return val;
    }
    const u = random();
    const v = random();
    const mag = Math.sqrt(-2 * Math.log(u));
    spare = mag * Math.cos(2 * Math.PI * v);
    return mag * Math.sin(2 * Math.PI * v);
  };
}
