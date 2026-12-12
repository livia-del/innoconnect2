const styleExplorerGame = (() => {
  const { styles } = styleExplorerData;

  const defaultRounds = 10;
  const keys = Object.keys(styles);
  const weight = (image, style) => image.weights[style] ?? 0;
  const pairKey = (pair) => pair.map(image => image.id).sort().join('|');

  function summarize(history) {
    return keys.map(style => {
      let selected = 0;
      let exposure = 0;
      for (const round of history) {
        selected += weight(round.choice, style);
        exposure += round.pair.reduce((sum, image) => sum + weight(image, style), 0);
      }
      return { style, selected, exposure, score: exposure ? 100 * selected / exposure : null };
    }).sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.selected - a.selected);
  }

  const openingPairs = [
    ['Japanese', 'Industrial'],
    ['Korean', 'Western'],
    ['Scandinavian', 'Vintage'],
    ['Modern', 'Wabi-sabi'],
  ];

  function nextPair(images, history, skipped = new Set(), random = Math.random) {
    const ranking = summarize(history);
    const usedPairs = new Set(history.map(round => pairKey(round.pair)));
    const uses = new Map();
    for (const { pair } of history) {
      for (const image of pair) uses.set(image.id, (uses.get(image.id) ?? 0) + 1);
    }

    // 先用反差鮮明的純風格建立基礎曝光，再用混搭比較細化結果。
    const opening = openingPairs[history.length];
    const leaders = ranking.filter(item => item.selected > 0).slice(0, 2);
    let bestNew;
    let bestRepeat;
    for (let i = 0; i < images.length; i++) {
      const a = images[i];
      for (const b of images.slice(i + 1)) {
        const pair = [a, b];
        const key = pairKey(pair);
        if (skipped.has(key)) continue;
        const matchesOpening = opening && (
          (weight(a, opening[0]) === 10000 && weight(b, opening[1]) === 10000) ||
          (weight(b, opening[0]) === 10000 && weight(a, opening[1]) === 10000)
        );
        const balance = ranking.reduce((sum, { style, exposure }) =>
          sum + (weight(a, style) + weight(b, style)) / (10000 + exposure), 0);
        const contrast = keys.reduce((sum, style) =>
          sum + Math.abs(weight(a, style) - weight(b, style)) / 20000, 0);
        const mixtures = pair.filter(image => Object.keys(image.weights).length > 1);
        const affinity = leaders.reduce((sum, { style }, index) =>
          sum + Math.max(0, ...mixtures.map(image => weight(image, style))) / (10000 * (index + 1)), 0);
        const reuse = (uses.get(a.id) ?? 0) + (uses.get(b.id) ?? 0);
        const score = (matchesOpening ? 100 : 0) + balance * 2 + contrast +
          mixtures.length * (opening ? -1 : 0.85) + affinity * (opening ? 0 : 4) -
          reuse * 5 + random() * 0.2;
        const candidate = { pair, score };
        if (!usedPairs.has(key)) {
          if (!bestNew || score > bestNew.score) bestNew = candidate;
        } else if (!bestRepeat || score > bestRepeat.score) {
          bestRepeat = candidate;
        }
      }
    }

    const result = bestNew ?? bestRepeat;
    if (!result) return null;
    return random() < 0.5 ? result.pair.reverse() : result.pair;
  }

  function recommendation(style, history, images) {
    const relevant = history.map(round => round.choice).filter(image => weight(image, style) > 0);
    const rankedImages = [...new Set(relevant)].sort((a, b) =>
      weight(b, style) - weight(a, style));
    const representative = rankedImages[0] ?? images.find(image => weight(image, style) === 10000)
      ?? images.find(image => weight(image, style) > 0);

    // 同一特徵須出現在至少兩張選中且不重複的圖片，才列為偏好線索。
    function supported(field) {
      const evidence = new Map();
      for (const image of rankedImages) {
        for (const tag of image[field]) {
          const entry = evidence.get(tag) ?? { count: 0, weight: 0 };
          entry.count++;
          entry.weight += weight(image, style);
          evidence.set(tag, entry);
        }
      }
      return [...evidence].filter(([, entry]) => entry.count >= 2)
        .sort(([, a], [, b]) => b.weight - a.weight).slice(0, 3).map(([tag]) => tag);
    }

    return {
      representative, count: relevant.length,
      materials: supported('materials'), colors: supported('colors'),
      furniture: supported('furniture'), atmosphere: supported('atmosphere'),
    };
  }

  return { defaultRounds, nextPair, recommendation, summarize };
})();
