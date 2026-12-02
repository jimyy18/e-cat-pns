/**
 * Fisher-Yates (Durstenfeld) shuffle. Tidak memodifikasi array asli.
 * @template T
 * @param {T[]} items
 * @param {() => number} [random] fungsi acak [0, 1), dapat diganti untuk pengujian.
 * @returns {T[]}
 */
export function fisherYatesShuffle(items, random = Math.random) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

/**
 * Mengambil `count` elemen acak tanpa pengulangan.
 * @template T
 * @param {T[]} items
 * @param {number} count
 * @param {() => number} [random]
 * @returns {T[]}
 */
export function pickRandom(items, count, random = Math.random) {
  if (count > items.length) {
    throw new RangeError(`Tidak dapat mengambil ${count} item dari ${items.length} item.`);
  }
  return fisherYatesShuffle(items, random).slice(0, count);
}

/**
 * Generator angka acak deterministik (mulberry32) untuk pengujian.
 * @param {number} seed
 * @returns {() => number}
 */
export function createSeededRandom(seed) {
  let state = seed >>> 0;
  return function seededRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
