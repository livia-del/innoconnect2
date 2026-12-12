const personalityScoring = (() => {
  const dimensions = [
    { title: '公領域辦公需求', labels: ['跨界辦公 W', '純享生活 L'], codes: ['W', 'L'], questions: ['Q1'], threshold: 1 },
    { title: '下廚與油煙強度', labels: ['自煮料理 C', '輕食外送 E'], codes: ['C', 'E'], questions: ['Q5', 'Q6', 'Q7', 'Q8'], threshold: 2 },
    { title: '公領域互動邊界', labels: ['共享共融 G', '私密領域 P'], codes: ['G', 'P'], questions: ['Q9', 'Q10', 'Q11'], threshold: 2 },
    { title: '收納與空間系統型態', labels: ['固定系統 S', '動態模組 D'], codes: ['S', 'D'], questions: ['Q12', 'Q13', 'Q14', 'Q15', 'Q16'], threshold: 3 },
  ];
  const total = 16;
  const optionKeys = 'ABCD';

  function sequence(answers) {
    const branch = answers.Q1 === 'A' ? 'W' : answers.Q1 === 'B' ? 'L' : null;
    if (!branch) return ['Q1'];
    return ['Q1', ...[2, 3, 4].map(number => `Q${number}-${branch}`),
      ...dimensions.slice(1).flatMap(dimension => dimension.questions)];
  }

  function validAnswer(id, answer) {
    return typeof answer === 'string' && answer.length === 1 &&
      optionKeys.slice(0, personalityQuestionBank[id][2].length).includes(answer);
  }

  function cleanAnswers(raw = {}) {
    const answers = {};
    for (const id of sequence(raw)) {
      if (validAnswer(id, raw[id])) answers[id] = raw[id];
    }
    return answers;
  }

  function score(raw) {
    const answers = cleanAnswers(raw);
    if (Object.keys(answers).length !== total) return null;
    const breakdown = dimensions.map(dimension => {
      const a = dimension.questions.filter(id => answers[id] === 'A').length;
      const count = dimension.questions.length;
      return { ...dimension, a, b: count - a, count,
        winner: dimension.codes[a >= dimension.threshold ? 0 : 1] };
    });
    return { code: breakdown.map(item => item.winner).join('-'), breakdown };
  }

  function restore(raw) {
    const answers = cleanAnswers(raw?.answers ?? {});
    const route = sequence(answers);
    const missing = route.findIndex(id => !answers[id]);
    const requested = Number.isInteger(raw?.index) ? raw.index : 0;
    const index = Math.max(0, Math.min(requested, missing < 0 ? route.length - 1 : missing));
    const complete = Object.keys(answers).length === total;
    return {
      answers, index,
      screen: complete && raw?.screen === 'result' ? 'result' : raw?.screen === 'intro' || !raw ? 'intro' : 'question',
      confirmed: complete && raw?.screen === 'result' && raw.confirmed === true,
    };
  }

  return { dimensions, total, optionKeys, sequence, cleanAnswers, score, restore };
})();
