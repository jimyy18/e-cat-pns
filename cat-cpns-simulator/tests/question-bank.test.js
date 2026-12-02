import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkQuota,
  groupByCategory,
  isSafeSvg,
  validateQuestion,
  validateQuestionBank,
} from '../assets/js/services/question.service.js';
import { QUESTION_BANK_CONFIG, SIMULATION_CONFIG } from '../assets/js/config.js';
import { loadAllBanks, makeBinaryQuestion, makeTkpQuestion } from './helpers.js';

test('Bank soal bawaan valid dan mencukupi kuota 30/35/45', () => {
  const banks = loadAllBanks();
  const allQuestions = [];
  Object.entries(banks).forEach(([category, questions]) => {
    const { validQuestions, errors } = validateQuestionBank(questions, category);
    assert.deepEqual(errors, [], `${category} memiliki error validasi`);
    assert.equal(validQuestions.length, questions.length);
    allQuestions.push(...questions);
  });
  const crossCheck = validateQuestionBank(allQuestions);
  assert.deepEqual(crossCheck.errors, [], 'ID/teks harus unik lintas kategori');
  assert.equal(checkQuota(banks).sufficient, true);
  assert.equal(banks.TWK.length >= SIMULATION_CONFIG.categories.TWK, true);
});

test('Bank soal bawaan hanya memakai topik yang terdaftar dan semuanya terisi', () => {
  const banks = loadAllBanks();
  Object.entries(QUESTION_BANK_CONFIG.topics).forEach(([category, allowed]) => {
    const used = new Set(banks[category].map((question) => question.topic));
    allowed.forEach((topic) => assert.ok(used.has(topic), `${category} kehilangan topik ${topic}`));
    used.forEach((topic) => assert.ok(allowed.includes(topic), `${category} memakai topik tak terdaftar: ${topic}`));
  });
});

test('validateQuestion memvalidasi source, reviewStatus, dan SVG', () => {
  const ok = { ...makeBinaryQuestion('M1', 'TIU'), source: 'Penyusunan mandiri', reviewStatus: 'needs_review' };
  assert.deepEqual(validateQuestion(ok, 'TIU'), []);
  assert.ok(validateQuestion({ ...ok, reviewStatus: 'draft' }, 'TIU').some((message) => message.includes('reviewStatus')));
  assert.ok(validateQuestion({ ...ok, source: '  ' }, 'TIU').some((message) => message.includes('source')));

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="5" height="5"/></svg>';
  assert.equal(isSafeSvg(svg), true);
  assert.equal(isSafeSvg('<svg><script>alert(1)</script></svg>'), false);
  assert.equal(isSafeSvg('<svg onload="alert(1)"></svg>'), false);
  assert.equal(isSafeSvg('<div>bukan svg</div>'), false);
  assert.deepEqual(validateQuestion({ ...ok, figureSvg: svg }, 'TIU'), []);
  assert.ok(validateQuestion({ ...ok, figureSvg: '<svg onload="x()"></svg>' }, 'TIU').some((message) => message.includes('figureSvg')));
  const badOption = structuredClone(ok);
  badOption.options[2].svg = '<svg><script></script></svg>';
  assert.ok(validateQuestion(badOption, 'TIU').some((message) => message.includes('gambar pilihan ke-3')));
});

test('Soal figural dengan kalimat perintah sama tetapi gambar berbeda tidak dianggap duplikat', () => {
  const a = { ...makeBinaryQuestion('F1', 'TIU'), question: 'Gambar berikutnya adalah ...', figureSvg: '<svg><circle r="1"/></svg>' };
  const b = { ...makeBinaryQuestion('F2', 'TIU'), question: 'Gambar berikutnya adalah ...', figureSvg: '<svg><circle r="2"/></svg>' };
  const c = { ...makeBinaryQuestion('F3', 'TIU'), question: 'Gambar berikutnya adalah ...', figureSvg: '<svg><circle r="2"/></svg>' };
  const { validQuestions, errors } = validateQuestionBank([a, b, c], 'TIU');
  assert.deepEqual(validQuestions.map((question) => question.id), ['F1', 'F2']);
  assert.equal(errors.length, 1);
});

test('groupByCategory dapat mengecualikan soal needs_review', () => {
  const questions = [
    { ...makeBinaryQuestion('R1', 'TWK'), reviewStatus: 'approved' },
    { ...makeBinaryQuestion('R2', 'TWK'), reviewStatus: 'needs_review' },
    makeBinaryQuestion('R3', 'TWK'),
  ];
  assert.equal(groupByCategory(questions, { includeNeedsReview: true }).TWK.length, 3);
  assert.deepEqual(groupByCategory(questions, { includeNeedsReview: false }).TWK.map((question) => question.id), ['R1', 'R3']);
});

test('validateQuestion menolak soal TWK/TIU tanpa tepat satu jawaban benar', () => {
  const noCorrect = makeBinaryQuestion('X1', 'TWK');
  noCorrect.options.forEach((option) => {
    option.isCorrect = false;
  });
  assert.ok(validateQuestion(noCorrect, 'TWK').some((message) => message.includes('tepat satu')));

  const twoCorrect = makeBinaryQuestion('X2', 'TIU');
  twoCorrect.options[1].isCorrect = true;
  assert.ok(validateQuestion(twoCorrect, 'TIU').some((message) => message.includes('tepat satu')));
});

test('validateQuestion menolak jumlah pilihan selain lima', () => {
  const question = makeBinaryQuestion('X3', 'TWK');
  question.options.pop();
  assert.ok(validateQuestion(question, 'TWK').some((message) => message.includes('5 pilihan')));
});

test('validateQuestion menolak bobot TKP di luar 1–5 atau bukan bilangan bulat', () => {
  assert.ok(validateQuestion(makeTkpQuestion('K1', [0, 2, 3, 4, 5]), 'TKP').length > 0);
  assert.ok(validateQuestion(makeTkpQuestion('K2', [1, 2, 3, 4, 6]), 'TKP').length > 0);
  assert.ok(validateQuestion(makeTkpQuestion('K3', [1, 2.5, 3, 4, 5]), 'TKP').length > 0);
  assert.deepEqual(validateQuestion(makeTkpQuestion('K4'), 'TKP'), []);
});

test('validateQuestion menolak kategori yang tidak sesuai file', () => {
  const question = makeBinaryQuestion('X4', 'TIU');
  assert.ok(validateQuestion(question, 'TWK').some((message) => message.includes('tidak sesuai')));
});

test('validateQuestionBank mengeluarkan soal dengan ID duplikat', () => {
  const questions = [makeBinaryQuestion('D1', 'TWK'), { ...makeBinaryQuestion('D1', 'TWK'), question: 'Teks lain' }];
  const { validQuestions, errors } = validateQuestionBank(questions, 'TWK');
  assert.equal(validQuestions.length, 1);
  assert.ok(errors.some((message) => message.includes('duplikat')));
});

test('checkQuota melaporkan kekurangan soal tanpa menduplikasi', () => {
  const quota = checkQuota({ TWK: new Array(10).fill({}), TIU: new Array(35).fill({}), TKP: new Array(45).fill({}) });
  assert.equal(quota.sufficient, false);
  const twk = quota.details.find((detail) => detail.category === 'TWK');
  assert.deepEqual(twk, { category: 'TWK', required: 30, available: 10, sufficient: false });
});
