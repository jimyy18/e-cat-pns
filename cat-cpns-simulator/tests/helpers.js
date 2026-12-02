import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

export function loadBankFile(name) {
  return JSON.parse(readFileSync(join(projectRoot, 'data', `${name}.json`), 'utf8'));
}

export function loadAllBanks() {
  return { TWK: loadBankFile('twk'), TIU: loadBankFile('tiu'), TKP: loadBankFile('tkp') };
}

export function makeBinaryQuestion(id, category, correctId = 'A') {
  return {
    id,
    category,
    topic: 'Uji',
    difficulty: 'easy',
    question: `Pertanyaan ${id}`,
    options: ['A', 'B', 'C', 'D', 'E'].map((optionId) => ({
      id: optionId,
      text: `Pilihan ${optionId}`,
      isCorrect: optionId === correctId,
    })),
    explanation: 'Pembahasan.',
  };
}

export function makeTkpQuestion(id, scores = [1, 2, 3, 4, 5]) {
  return {
    id,
    category: 'TKP',
    topic: 'Uji',
    difficulty: 'easy',
    question: `Pertanyaan ${id}`,
    options: ['A', 'B', 'C', 'D', 'E'].map((optionId, index) => ({
      id: optionId,
      text: `Pilihan ${optionId}`,
      score: scores[index],
    })),
    explanation: 'Pembahasan.',
  };
}
