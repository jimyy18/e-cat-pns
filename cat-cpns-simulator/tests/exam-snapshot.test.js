import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExamSnapshot, isAttemptExpired, validateSessionIntegrity } from '../assets/js/services/exam.service.js';
import { calculateResult } from '../assets/js/services/scoring.service.js';
import { SIMULATION_CONFIG } from '../assets/js/config.js';
import { createSeededRandom } from '../assets/js/utils/shuffle.js';
import { loadAllBanks } from './helpers.js';

const banks = loadAllBanks();
const originalById = new Map(Object.values(banks).flat().map((question) => [question.id, question]));

function snapshot(seed, startedAt = 1_700_000_000_000) {
  return createExamSnapshot(banks, { random: createSeededRandom(seed), attemptId: `attempt-${seed}`, startedAt });
}

test('Snapshot berisi 110 soal dengan komposisi 30/35/45 tanpa duplikat', () => {
  const { attempt, attemptQuestions } = snapshot(1);
  assert.equal(attemptQuestions.length, 110);
  assert.equal(attempt.questionCount, 110);
  assert.deepEqual(attempt.categoryCounts, { TWK: 30, TIU: 35, TKP: 45 });
  assert.equal(new Set(attemptQuestions.map((item) => item.question.id)).size, 110);
  attemptQuestions.forEach((item, index) => assert.equal(item.position, index));
  assert.deepEqual(validateSessionIntegrity(attempt, attemptQuestions), []);
});

test('Status awal in_progress dengan deadlineAt = startedAt + 6000 detik', () => {
  const startedAt = 1_700_000_000_000;
  const { attempt } = snapshot(2, startedAt);
  assert.equal(attempt.status, 'in_progress');
  assert.equal(attempt.startedAt, startedAt);
  assert.equal(attempt.deadlineAt, startedAt + SIMULATION_CONFIG.duration * 1000);
  assert.equal(isAttemptExpired(attempt, attempt.deadlineAt - 1), false);
  assert.equal(isAttemptExpired(attempt, attempt.deadlineAt), true);
});

test('Urutan soal teracak (kategori bercampur, berbeda antar-sesi)', () => {
  const first = snapshot(3).attemptQuestions.map((item) => item.question.id);
  const second = snapshot(4).attemptQuestions.map((item) => item.question.id);
  assert.notDeepEqual(first, second);
  const firstThirty = first.slice(0, 30);
  assert.ok(!firstThirty.every((id) => id.startsWith('TWK')), 'soal tidak boleh berurutan per kategori');
});

test('Urutan pilihan teracak tetapi kunci jawaban & bobot tetap melekat pada pilihan yang benar', () => {
  const { attemptQuestions } = snapshot(5);
  let reorderedCount = 0;
  attemptQuestions.forEach(({ question }) => {
    const original = originalById.get(question.id);
    const shuffledIds = question.options.map((option) => option.id).join('');
    if (shuffledIds !== 'ABCDE') reorderedCount += 1;
    assert.equal(question.options.length, 5);
    question.options.forEach((option) => {
      const originalOption = original.options.find((candidate) => candidate.id === option.id);
      assert.equal(option.text, originalOption.text);
      assert.equal(option.isCorrect, originalOption.isCorrect);
      assert.equal(option.score, originalOption.score);
    });
  });
  assert.ok(reorderedCount > 90, `mayoritas soal seharusnya teracak pilihannya (${reorderedCount}/110)`);
});

test('Snapshot tidak memodifikasi bank soal asli', () => {
  const before = JSON.stringify(banks);
  snapshot(6);
  assert.equal(JSON.stringify(banks), before);
});

test('groupByCategory=true menjaga urutan blok TWK → TIU → TKP', () => {
  const { attemptQuestions } = createExamSnapshot(banks, {
    config: { ...SIMULATION_CONFIG, groupByCategory: true },
    random: createSeededRandom(9),
  });
  const categories = attemptQuestions.map((item) => item.question.category);
  assert.deepEqual(categories.slice(0, 30), new Array(30).fill('TWK'));
  assert.deepEqual(categories.slice(30, 65), new Array(35).fill('TIU'));
  assert.deepEqual(categories.slice(65), new Array(45).fill('TKP'));
});

test('Bank soal kurang -> error INSUFFICIENT_QUESTIONS (tidak menduplikasi soal)', () => {
  assert.throws(
    () => createExamSnapshot({ ...banks, TIU: banks.TIU.slice(0, 20) }),
    (error) => error.code === 'INSUFFICIENT_QUESTIONS' && error.details.some((line) => line.startsWith('TIU')),
  );
});

test('End-to-end penilaian: menjawab kunci/bobot tertinggi pada snapshot teracak menghasilkan 550', () => {
  const { attempt, attemptQuestions } = snapshot(10);
  const answers = attemptQuestions.map(({ question }) => {
    const best =
      question.category === 'TKP'
        ? question.options.reduce((top, option) => (option.score > top.score ? option : top))
        : question.options.find((option) => option.isCorrect);
    return { questionId: question.id, selectedOptionId: best.id, isDoubtful: false };
  });
  const result = calculateResult({ attempt, attemptQuestions, answers }, { submittedAt: attempt.startedAt + 1000, submitReason: 'manual' });
  assert.equal(result.twk.score, 150);
  assert.equal(result.tiu.score, 175);
  assert.equal(result.tkp.score, 225);
  assert.equal(result.totalScore, 550);
  assert.equal(result.maxScore, 550);
});

test('Sesi rusak terdeteksi oleh validateSessionIntegrity', () => {
  const { attempt, attemptQuestions } = snapshot(11);
  const problems = validateSessionIntegrity(attempt, attemptQuestions.slice(0, 100));
  assert.ok(problems.length > 0);
});
