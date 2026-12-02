import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateResult,
  calculateTIU,
  calculateTKP,
  calculateTWK,
  calculateTotal,
  evaluateEntry,
  generateEvaluation,
  getPassingGrade,
} from '../assets/js/services/scoring.service.js';
import { makeBinaryQuestion, makeTkpQuestion } from './helpers.js';

test('calculateTWK: benar 5, salah 0, kosong 0', () => {
  const entries = [
    { question: makeBinaryQuestion('T1', 'TWK', 'B'), selectedOptionId: 'B' },
    { question: makeBinaryQuestion('T2', 'TWK', 'C'), selectedOptionId: 'C' },
    { question: makeBinaryQuestion('T3', 'TWK', 'A'), selectedOptionId: 'E' },
    { question: makeBinaryQuestion('T4', 'TWK', 'A'), selectedOptionId: null },
  ];
  assert.deepEqual(calculateTWK(entries), { correct: 2, wrong: 1, unanswered: 1, total: 4, score: 10, maxScore: 20 });
});

test('calculateTIU: 30 soal benar dari 35 = 150, maks 175', () => {
  const entries = Array.from({ length: 35 }, (_, index) => ({
    question: makeBinaryQuestion(`I${index}`, 'TIU', 'D'),
    selectedOptionId: index < 30 ? 'D' : index < 33 ? 'A' : null,
  }));
  const result = calculateTIU(entries);
  assert.equal(result.correct, 30);
  assert.equal(result.wrong, 3);
  assert.equal(result.unanswered, 2);
  assert.equal(result.score, 150);
  assert.equal(result.maxScore, 175);
});

test('calculateTKP memakai bobot pilihan, bukan benar/salah', () => {
  const entries = [
    { question: makeTkpQuestion('K1', [3, 5, 1, 2, 4]), selectedOptionId: 'B' }, // 5
    { question: makeTkpQuestion('K2', [3, 5, 1, 2, 4]), selectedOptionId: 'C' }, // 1
    { question: makeTkpQuestion('K3', [3, 5, 1, 2, 4]), selectedOptionId: 'E' }, // 4
    { question: makeTkpQuestion('K4', [3, 5, 1, 2, 4]), selectedOptionId: null }, // 0
  ];
  assert.deepEqual(calculateTKP(entries), { answered: 3, unanswered: 1, total: 4, score: 10, maxScore: 20 });
});

test('evaluateEntry tetap benar walaupun urutan pilihan diacak (berbasis id, bukan posisi)', () => {
  const question = makeBinaryQuestion('X', 'TWK', 'C');
  question.options.reverse(); // C kini di posisi tengah tetap, tetapi A di posisi terakhir
  assert.equal(evaluateEntry({ question, selectedOptionId: 'C' }).status, 'correct');
  assert.equal(evaluateEntry({ question, selectedOptionId: 'E' }).status, 'wrong');
  assert.equal(evaluateEntry({ question, selectedOptionId: 'Z' }).status, 'unanswered', 'id tak dikenal dianggap kosong');
});

test('Skor maksimal total 550 (30×5 + 35×5 + 45×5)', () => {
  const twk = calculateTWK(Array.from({ length: 30 }, (_, i) => ({ question: makeBinaryQuestion(`W${i}`, 'TWK'), selectedOptionId: 'A' })));
  const tiu = calculateTIU(Array.from({ length: 35 }, (_, i) => ({ question: makeBinaryQuestion(`I${i}`, 'TIU'), selectedOptionId: 'A' })));
  const tkp = calculateTKP(Array.from({ length: 45 }, (_, i) => ({ question: makeTkpQuestion(`K${i}`), selectedOptionId: 'E' })));
  assert.deepEqual([twk.score, tiu.score, tkp.score], [150, 175, 225]);
  assert.deepEqual(calculateTotal({ twk, tiu, tkp }), { totalScore: 550, maxScore: 550 });
});

test('getPassingGrade: tahun tanpa ketentuan memakai tahun acuan dengan peringatan', () => {
  const passingGrade = getPassingGrade(2026, 2024);
  assert.equal(passingGrade.referenceYear, 2024);
  assert.equal(passingGrade.isOfficialForSimulationYear, false);
  assert.ok(passingGrade.warning.includes('2026'));
  assert.deepEqual(passingGrade.thresholds, { TWK: 65, TIU: 80, TKP: 166 });
});

test('getPassingGrade: memakai ketentuan tahun yang sama bila tersedia & terverifikasi', () => {
  const custom = { 2027: { TWK: 70, TIU: 85, TKP: 170, verified: true, reference: 'Uji' } };
  const passingGrade = getPassingGrade(2027, 2024, custom);
  assert.equal(passingGrade.referenceYear, 2027);
  assert.equal(passingGrade.isOfficialForSimulationYear, true);
  assert.equal(passingGrade.warning, null);
});

test('getPassingGrade: tanpa ketentuan sama sekali -> thresholds null', () => {
  const passingGrade = getPassingGrade(2030, 2029, {});
  assert.equal(passingGrade.thresholds, null);
  const evaluation = generateEvaluation(
    { twk: { score: 100, maxScore: 150, unanswered: 0 }, tiu: { score: 100, maxScore: 175, unanswered: 0 }, tkp: { score: 180, maxScore: 225, unanswered: 0 }, totalScore: 380, maxScore: 550 },
    passingGrade,
  );
  assert.equal(evaluation.passed, null);
});

test('generateEvaluation: status per kategori, terkuat, dan prioritas latihan', () => {
  const scores = {
    twk: { score: 60, maxScore: 150, unanswered: 2 },
    tiu: { score: 120, maxScore: 175, unanswered: 0 },
    tkp: { score: 190, maxScore: 225, unanswered: 0 },
    totalScore: 370,
    maxScore: 550,
  };
  const evaluation = generateEvaluation(scores, getPassingGrade(2026, 2024));
  assert.equal(evaluation.passed, false);
  const twk = evaluation.categories.find((item) => item.category === 'TWK');
  assert.equal(twk.passed, false);
  assert.equal(twk.gap, 5);
  assert.equal(evaluation.strongestCategory, 'TKP');
  assert.deepEqual(evaluation.needsImprovement, ['TWK']);
  assert.equal(evaluation.percentage, 67.3);
});

test('generateEvaluation: tepat di ambang batas dinyatakan memenuhi', () => {
  const scores = {
    twk: { score: 65, maxScore: 150, unanswered: 0 },
    tiu: { score: 80, maxScore: 175, unanswered: 0 },
    tkp: { score: 166, maxScore: 225, unanswered: 0 },
    totalScore: 311,
    maxScore: 550,
  };
  assert.equal(generateEvaluation(scores, getPassingGrade(2026, 2024)).passed, true);
});

test('calculateResult menggabungkan snapshot soal dan jawaban', () => {
  const attemptQuestions = [
    { position: 0, question: makeBinaryQuestion('W1', 'TWK', 'A') },
    { position: 1, question: makeBinaryQuestion('I1', 'TIU', 'B') },
    { position: 2, question: makeTkpQuestion('K1', [2, 4, 5, 1, 3]) },
  ];
  const answers = [
    { questionId: 'W1', selectedOptionId: 'A', isDoubtful: false },
    { questionId: 'I1', selectedOptionId: 'C', isDoubtful: true },
    { questionId: 'K1', selectedOptionId: 'B', isDoubtful: false },
  ];
  const result = calculateResult(
    { attempt: { id: 'a1', config: { year: 2026 } }, attemptQuestions, answers },
    { submittedAt: 1, submitReason: 'manual' },
  );
  assert.equal(result.twk.score, 5);
  assert.equal(result.tiu.score, 0);
  assert.equal(result.tiu.wrong, 1);
  assert.equal(result.tkp.score, 4);
  assert.equal(result.totalScore, 9);
  assert.equal(result.maxScore, 15);
});
