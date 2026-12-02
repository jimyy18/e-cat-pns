import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { QUESTION_BANK_CONFIG } from '../assets/js/config.js';
import { isSafeSvg } from '../assets/js/services/question.service.js';
import { createExamSnapshot } from '../assets/js/services/exam.service.js';
import { calculateResult } from '../assets/js/services/scoring.service.js';
import { createSeededRandom } from '../assets/js/utils/shuffle.js';
import { loadAllBanks } from './helpers.js';

const banks = loadAllBanks();
const all = Object.values(banks).flat();

const TOPIC_TARGETS = {
  TWK: { Nasionalisme: 30, Integritas: 30, 'Bela Negara': 30, 'Pilar Negara': 35, 'Bahasa Negara': 25 },
  TIU: {
    'Analogi verbal': 25, Silogisme: 25, Analitis: 25, Numerik: 35, 'Deret angka': 25, 'Perbandingan kuantitatif': 20, Figural: 20,
  },
  TKP: {
    'Pelayanan Publik': 40, 'Jejaring Kerja': 30, 'Sosial Budaya': 30, 'Teknologi Informasi': 30, Profesionalisme: 35, Adaptasi: 25, Integritas: 35,
  },
};

function countBy(list, key) {
  return list.reduce((acc, item) => ({ ...acc, [item[key]]: (acc[item[key]] ?? 0) + 1 }), {});
}

test('Jumlah soal: TWK 150, TIU 175, TKP 225, total 550', () => {
  assert.equal(banks.TWK.length, 150);
  assert.equal(banks.TIU.length, 175);
  assert.equal(banks.TKP.length, 225);
  assert.equal(all.length, 550);
});

test('Distribusi topik sesuai target per kategori', () => {
  Object.entries(TOPIC_TARGETS).forEach(([category, targets]) => {
    assert.deepEqual(countBy(banks[category], 'topic'), targets, `distribusi topik ${category}`);
    assert.deepEqual(Object.keys(targets).sort(), [...QUESTION_BANK_CONFIG.topics[category]].sort());
  });
});

test('Setiap soal memiliki ID unik, pembahasan, source, reviewStatus, dan difficulty valid', () => {
  assert.equal(new Set(all.map((question) => question.id)).size, all.length);
  all.forEach((question) => {
    assert.ok(question.explanation?.trim(), `${question.id}: pembahasan kosong`);
    assert.ok(question.source?.trim(), `${question.id}: source kosong`);
    assert.ok(QUESTION_BANK_CONFIG.reviewStatuses.includes(question.reviewStatus), `${question.id}: reviewStatus`);
    assert.ok(['easy', 'medium', 'hard'].includes(question.difficulty), `${question.id}: difficulty`);
    assert.equal(question.options.length, 5, `${question.id}: harus 5 opsi`);
    assert.equal(new Set(question.options.map((option) => option.text.trim())).size, 5, `${question.id}: teks opsi duplikat`);
  });
});

test('TWK/TIU memiliki tepat satu jawaban benar', () => {
  [...banks.TWK, ...banks.TIU].forEach((question) => {
    assert.equal(question.options.filter((option) => option.isCorrect === true).length, 1, question.id);
  });
});

test('TKP: tanpa isCorrect, bobot permutasi 1–5 (tepat satu bobot 5 dan satu bobot 1)', () => {
  banks.TKP.forEach((question) => {
    const scores = question.options.map((option) => option.score).sort();
    assert.deepEqual(scores, [1, 2, 3, 4, 5], question.id);
    question.options.forEach((option) => assert.equal('isCorrect' in option, false, `${question.id}: ada isCorrect`));
  });
});

test('TKP: posisi jawaban terbaik bervariasi dan tidak selalu opsi terpanjang', () => {
  const positions = countBy(
    banks.TKP.map((question) => ({ pos: question.options.findIndex((option) => option.score === 5) })),
    'pos',
  );
  [0, 1, 2, 3, 4].forEach((pos) => assert.ok((positions[pos] ?? 0) >= banks.TKP.length * 0.1, `posisi ${pos} terlalu jarang`));
  const longestIsBest = banks.TKP.filter((question) => {
    const longest = question.options.reduce((a, b) => (b.text.length > a.text.length ? b : a));
    return longest.score === 5;
  }).length;
  assert.ok(longestIsBest / banks.TKP.length <= 0.5, `opsi bobot 5 terpanjang pada ${longestIsBest} soal`);
});

test('Tidak ada soal yang nyaris identik (Jaccard teks soal + kunci < 0,8)', () => {
  const tokens = (text) => new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? []);
  Object.entries(banks).forEach(([category, questions]) => {
    const signatures = questions
      .filter((question) => !question.figureSvg)
      .map((question) => {
        const key = question.options.find((option) => option.isCorrect || option.score === 5).text;
        const stem = question.question.replace('Hubungan yang tepat antara P dan Q adalah ...', '');
        const set = tokens(`${stem} ${key}`);
        set.delete('p');
        set.delete('q');
        return { id: question.id, set };
      });
    for (let i = 0; i < signatures.length; i += 1) {
      for (let j = i + 1; j < signatures.length; j += 1) {
        const a = signatures[i].set;
        const b = signatures[j].set;
        const inter = [...a].filter((token) => b.has(token)).length;
        const similarity = inter / (a.size + b.size - inter);
        assert.ok(similarity < 0.8, `${category}: ${signatures[i].id} mirip ${signatures[j].id} (${similarity.toFixed(2)})`);
      }
    }
  });
});

test('Soal figural memiliki gambar; soal figural SVG memiliki SVG aman pada soal dan kelima opsi', () => {
  const figural = banks.TIU.filter((question) => question.topic === 'Figural');
  assert.equal(figural.length, 20);
  figural.forEach((question) => assert.ok(question.figure || question.figureSvg, `${question.id}: tanpa gambar`));
  const svgQuestions = figural.filter((question) => question.figureSvg);
  assert.ok(svgQuestions.length >= 16);
  svgQuestions.forEach((question) => {
    assert.ok(isSafeSvg(question.figureSvg), `${question.id}: figureSvg`);
    assert.ok(question.figureAlt?.trim(), `${question.id}: figureAlt`);
    question.options.forEach((option) => assert.ok(isSafeSvg(option.svg), `${question.id}/${option.id}: svg opsi`));
    assert.equal(new Set(question.options.map((option) => option.svg)).size, 5, `${question.id}: svg opsi duplikat`);
  });
});

test('Metadata bank soal konsisten dengan isi file', () => {
  const metadata = JSON.parse(readFileSync(new URL('../data/question-metadata.json', import.meta.url), 'utf8'));
  assert.deepEqual(metadata.totals, { TWK: 150, TIU: 175, TKP: 225, ALL: 550 });
  const needsReview = all.filter((question) => question.reviewStatus === 'needs_review').map((question) => question.id);
  assert.deepEqual(metadata.needsReview.map((item) => item.id), needsReview);
});

test('Integrasi: pengacakan opsi menjaga kunci & bobot, dan jawaban terbaik menghasilkan skor 550', () => {
  const byId = new Map(all.map((question) => [question.id, question]));
  for (const seed of [11, 22, 33]) {
    const { attempt, attemptQuestions } = createExamSnapshot(banks, { random: createSeededRandom(seed), attemptId: `q-${seed}`, startedAt: 1 });
    assert.deepEqual(attempt.categoryCounts, { TWK: 30, TIU: 35, TKP: 45 });
    attemptQuestions.forEach(({ question }) => {
      const original = byId.get(question.id);
      question.options.forEach((option) => {
        const source = original.options.find((candidate) => candidate.id === option.id);
        assert.equal(option.text, source.text);
        assert.equal(option.isCorrect, source.isCorrect);
        assert.equal(option.score, source.score);
        assert.equal(option.svg, source.svg);
      });
    });
    const answers = attemptQuestions.map(({ question }) => ({
      questionId: question.id,
      selectedOptionId: question.options.find((option) => option.isCorrect === true || option.score === 5).id,
    }));
    const result = calculateResult({ attempt, attemptQuestions, answers }, { submittedAt: 2, submitReason: 'manual' });
    assert.equal(result.totalScore, 550);
    assert.equal(result.maxScore, 550);
  }
});
