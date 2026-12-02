import { CATEGORY_KEYS, REGULATION_CONFIG, SIMULATION_CONFIG } from '../config.js';

/**
 * Mesin penilaian. Seluruh fungsi bersifat murni (tanpa I/O) sehingga mudah diuji.
 *
 * "Entry" = { question, selectedOptionId } dengan question adalah snapshot soal
 * (berisi options lengkap dengan isCorrect / score).
 */

/**
 * Menilai satu soal.
 * @returns {{ status: 'correct'|'wrong'|'answered'|'unanswered', points: number, maxPoints: number,
 *            selectedOption: object|null, correctOption: object|null, bestOption: object|null }}
 */
export function evaluateEntry({ question, selectedOptionId }) {
  const rule = REGULATION_CONFIG.scoringRules[question.category];
  if (!rule) throw new Error(`Aturan penilaian untuk kategori ${question.category} tidak ditemukan.`);

  const selectedOption = question.options.find((option) => option.id === selectedOptionId) ?? null;

  if (rule.type === 'binary') {
    const correctOption = question.options.find((option) => option.isCorrect === true) ?? null;
    const base = { maxPoints: rule.correctPoints, selectedOption, correctOption, bestOption: correctOption };
    if (!selectedOption) return { ...base, status: 'unanswered', points: rule.unansweredPoints };
    if (selectedOption.isCorrect === true) return { ...base, status: 'correct', points: rule.correctPoints };
    return { ...base, status: 'wrong', points: rule.wrongPoints };
  }

  // weighted (TKP)
  const bestOption = question.options.reduce(
    (best, option) => (best === null || option.score > best.score ? option : best),
    null,
  );
  const base = { maxPoints: rule.maxWeight, selectedOption, correctOption: null, bestOption };
  if (!selectedOption) return { ...base, status: 'unanswered', points: rule.unansweredPoints };
  return { ...base, status: 'answered', points: selectedOption.score };
}

function calculateBinaryCategory(entries, category) {
  const rule = REGULATION_CONFIG.scoringRules[category];
  const summary = { correct: 0, wrong: 0, unanswered: 0, total: entries.length, score: 0, maxScore: 0 };
  entries.forEach((entry) => {
    const evaluation = evaluateEntry(entry);
    summary[evaluation.status] += 1;
    summary.score += evaluation.points;
  });
  summary.maxScore = entries.length * rule.correctPoints;
  return summary;
}

/** @param {{ question: object, selectedOptionId: string|null }[]} entries soal TWK */
export function calculateTWK(entries) {
  return calculateBinaryCategory(entries, 'TWK');
}

/** @param {{ question: object, selectedOptionId: string|null }[]} entries soal TIU */
export function calculateTIU(entries) {
  return calculateBinaryCategory(entries, 'TIU');
}

/** @param {{ question: object, selectedOptionId: string|null }[]} entries soal TKP */
export function calculateTKP(entries) {
  const rule = REGULATION_CONFIG.scoringRules.TKP;
  const summary = { answered: 0, unanswered: 0, total: entries.length, score: 0, maxScore: 0 };
  entries.forEach((entry) => {
    const evaluation = evaluateEntry(entry);
    summary[evaluation.status] += 1;
    summary.score += evaluation.points;
  });
  summary.maxScore = entries.length * rule.maxWeight;
  return summary;
}

/**
 * @param {{ twk: {score:number,maxScore:number}, tiu: {score:number,maxScore:number}, tkp: {score:number,maxScore:number} }} categoryScores
 */
export function calculateTotal({ twk, tiu, tkp }) {
  const totalScore = twk.score + tiu.score + tkp.score;
  const maxScore = twk.maxScore + tiu.maxScore + tkp.maxScore;
  return { totalScore, maxScore };
}

/**
 * Mengambil passing grade untuk simulasi.
 * Tidak mengasumsikan ketentuan tahun sebelumnya berlaku: jika tahun simulasi belum
 * memiliki ketentuan, tahun acuan dipakai dengan status peringatan.
 */
export function getPassingGrade(
  simulationYear = SIMULATION_CONFIG.year,
  referenceYear = SIMULATION_CONFIG.passingGradeReferenceYear,
  passingGrades = REGULATION_CONFIG.passingGrades,
) {
  const sameYearRule = passingGrades[simulationYear];
  const usedYear = sameYearRule ? simulationYear : referenceYear;
  const rule = passingGrades[usedYear];

  if (!rule) {
    return {
      simulationYear,
      referenceYear: null,
      thresholds: null,
      reference: null,
      verified: false,
      isOfficialForSimulationYear: false,
      warning: `Passing grade untuk tahun ${simulationYear} belum dikonfigurasi dan tidak ada tahun acuan. Status kelulusan tidak dapat ditentukan.`,
    };
  }

  const isOfficialForSimulationYear = usedYear === simulationYear && rule.verified === true;
  let warning = null;
  if (usedYear !== simulationYear) {
    warning = `Ketentuan passing grade ${simulationYear} belum tersedia di konfigurasi. Simulasi memakai nilai acuan tahun ${usedYear} sebagai pembanding, bukan ketentuan resmi ${simulationYear}.`;
  } else if (!rule.verified) {
    warning = `Passing grade tahun ${usedYear} belum diverifikasi terhadap dokumen resmi.`;
  }
  if (usedYear !== simulationYear && !rule.verified) {
    warning += ` Nilai acuan ${usedYear} juga belum diverifikasi terhadap dokumen resmi.`;
  }

  return {
    simulationYear,
    referenceYear: usedYear,
    thresholds: { TWK: rule.TWK, TIU: rule.TIU, TKP: rule.TKP },
    reference: rule.reference ?? null,
    verified: rule.verified === true,
    isOfficialForSimulationYear,
    warning,
  };
}

function toPercent(score, maxScore) {
  return maxScore > 0 ? Math.round((score / maxScore) * 1000) / 10 : 0;
}

/**
 * Membuat evaluasi: status passing grade, persentase, kategori terkuat & yang perlu ditingkatkan.
 * @param {{ twk: object, tiu: object, tkp: object, totalScore: number, maxScore: number }} scores
 * @param {ReturnType<typeof getPassingGrade>} passingGrade
 */
export function generateEvaluation(scores, passingGrade) {
  const categoryScores = { TWK: scores.twk, TIU: scores.tiu, TKP: scores.tkp };
  const thresholds = passingGrade?.thresholds ?? null;

  const categories = CATEGORY_KEYS.map((category) => {
    const { score, maxScore } = categoryScores[category];
    const threshold = thresholds ? thresholds[category] : null;
    return {
      category,
      score,
      maxScore,
      percentage: toPercent(score, maxScore),
      threshold,
      passed: threshold === null ? null : score >= threshold,
      gap: threshold === null ? null : Math.max(0, threshold - score),
    };
  });

  const passed = thresholds ? categories.every((item) => item.passed) : null;
  const byPercentageDesc = [...categories].sort((first, second) => second.percentage - first.percentage);
  const strongestCategory = byPercentageDesc[0].category;

  const failing = categories.filter((item) => item.passed === false);
  const needsImprovement = failing.length
    ? failing.sort((first, second) => second.gap / second.maxScore - first.gap / first.maxScore).map((item) => item.category)
    : [byPercentageDesc[byPercentageDesc.length - 1].category];

  const percentage = toPercent(scores.totalScore, scores.maxScore);
  const summary = [];
  summary.push(`Total nilai ${scores.totalScore} dari ${scores.maxScore} (${percentage}%).`);
  if (passed === true) {
    summary.push('Seluruh kategori memenuhi nilai ambang batas acuan.');
  } else if (passed === false) {
    failing.forEach((item) => {
      summary.push(`${item.category} belum memenuhi ambang batas (${item.score}/${item.threshold}), kurang ${item.gap} poin.`);
    });
  } else {
    summary.push('Status ambang batas tidak dapat ditentukan karena passing grade belum dikonfigurasi.');
  }
  summary.push(`Kategori terkuat: ${strongestCategory} (${categories.find((item) => item.category === strongestCategory).percentage}%).`);
  summary.push(`Prioritas latihan: ${needsImprovement.join(', ')}.`);
  if (scores.twk.unanswered + scores.tiu.unanswered + scores.tkp.unanswered > 0) {
    const unanswered = scores.twk.unanswered + scores.tiu.unanswered + scores.tkp.unanswered;
    summary.push(`${unanswered} soal tidak dijawab. Soal kosong bernilai 0, jadi usahakan seluruh soal terisi (TIU/TWK tidak ada pengurangan nilai).`);
  }

  return { passed, percentage, categories, strongestCategory, needsImprovement, summary };
}

/**
 * Menghitung hasil lengkap dari snapshot soal dan jawaban.
 * @param {{ attempt: object, attemptQuestions: object[], answers: object[] }} context
 * @param {{ submittedAt: number, submitReason: string }} meta
 */
export function calculateResult({ attempt, attemptQuestions, answers }, { submittedAt, submitReason }) {
  const answerByQuestionId = new Map(answers.map((answer) => [answer.questionId, answer]));
  const entriesByCategory = Object.fromEntries(CATEGORY_KEYS.map((category) => [category, []]));

  attemptQuestions.forEach((item) => {
    const answer = answerByQuestionId.get(item.question.id);
    entriesByCategory[item.question.category].push({
      question: item.question,
      selectedOptionId: answer?.selectedOptionId ?? null,
    });
  });

  const twk = calculateTWK(entriesByCategory.TWK);
  const tiu = calculateTIU(entriesByCategory.TIU);
  const tkp = calculateTKP(entriesByCategory.TKP);
  const { totalScore, maxScore } = calculateTotal({ twk, tiu, tkp });
  const passingGrade = getPassingGrade(attempt.config?.year ?? SIMULATION_CONFIG.year);
  const evaluation = generateEvaluation({ twk, tiu, tkp, totalScore, maxScore }, passingGrade);

  return {
    attemptId: attempt.id,
    twk,
    tiu,
    tkp,
    totalScore,
    maxScore,
    percentage: evaluation.percentage,
    passingGrade,
    evaluation,
    submitReason,
    submittedAt,
    calculatedAt: submittedAt,
  };
}
