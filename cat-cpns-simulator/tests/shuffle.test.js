import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSeededRandom, fisherYatesShuffle, pickRandom } from '../assets/js/utils/shuffle.js';

test('fisherYatesShuffle mempertahankan seluruh elemen dan tidak memodifikasi array asli', () => {
  const original = Array.from({ length: 50 }, (_, index) => index);
  const snapshot = [...original];
  const shuffled = fisherYatesShuffle(original, createSeededRandom(42));
  assert.deepEqual(original, snapshot);
  assert.equal(shuffled.length, original.length);
  assert.deepEqual([...shuffled].sort((a, b) => a - b), original);
  assert.notDeepEqual(shuffled, original, 'urutan seharusnya berubah');
});

test('fisherYatesShuffle deterministik dengan seed yang sama', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f'];
  assert.deepEqual(fisherYatesShuffle(items, createSeededRandom(7)), fisherYatesShuffle(items, createSeededRandom(7)));
});

test('fisherYatesShuffle menghasilkan distribusi seragam (uji statistik sederhana)', () => {
  const random = createSeededRandom(123);
  const items = [0, 1, 2, 3, 4];
  const trials = 50000;
  const counts = items.map(() => items.map(() => 0)); // counts[item][position]
  for (let trial = 0; trial < trials; trial += 1) {
    fisherYatesShuffle(items, random).forEach((item, position) => {
      counts[item][position] += 1;
    });
  }
  const expected = trials / items.length;
  counts.flat().forEach((count) => {
    assert.ok(Math.abs(count - expected) / expected < 0.05, `frekuensi ${count} menyimpang >5% dari ${expected}`);
  });
});

test('fisherYatesShuffle menangani array kosong dan satu elemen', () => {
  assert.deepEqual(fisherYatesShuffle([]), []);
  assert.deepEqual(fisherYatesShuffle(['x']), ['x']);
});

test('pickRandom mengambil elemen unik sesuai jumlah dan menolak jumlah berlebih', () => {
  const items = Array.from({ length: 30 }, (_, index) => `Q${index}`);
  const picked = pickRandom(items, 10, createSeededRandom(5));
  assert.equal(picked.length, 10);
  assert.equal(new Set(picked).size, 10);
  picked.forEach((item) => assert.ok(items.includes(item)));
  assert.throws(() => pickRandom(items, 31), RangeError);
});
