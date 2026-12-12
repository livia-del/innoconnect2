(() => {
  const { images, styles } = styleExplorerData;
  const { defaultRounds, nextPair, recommendation, summarize } = styleExplorerGame;

  const $ = id => document.getElementById(id);
  const plannerStep = $('step3');
  const imagesById = new Map(images.map(image => [image.id, image]));
  const configuredRounds = Number(new URLSearchParams(location.search).get('rounds'));
  const total = Number.isSafeInteger(configuredRounds) && configuredRounds > 0
    ? configuredRounds : defaultRounds;
  const percent = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 2 });
  const instruction = '直接點選左圖或右圖即可開始。';
  const scoreText = score => score === null ? '未評估' : percent.format(score) + '%';
  const history = [];
  const unavailable = new Set();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let locked = true;
  let initialized = false;
  let renderVersion = 0;

  function notifyPlanner(style = '') {
    const rounds = history.map(({ pair, choice }) => ({
      pair: pair.map(image => image.id),
      choice: choice.id,
    }));
    plannerStep.dispatchEvent(new CustomEvent('style-rounds-change', { detail: { rounds, style } }));
  }

  function restoreRounds() {
    history.length = 0;
    const saved = JSON.parse(plannerStep.dataset.styleRounds || '[]');
    for (const round of saved.slice(0, total)) {
      if (!Array.isArray(round?.pair) || round.pair.length !== 2) break;
      const pair = round.pair.map(id => imagesById.get(id));
      const choice = pair.find(image => image?.id === round.choice);
      if (!choice || pair.some(image => !image) || pair[0] === pair[1]) break;
      history.push({ pair, choice });
    }
  }

  function showGame() {
    $('results').hidden = true;
    $('game').hidden = false;
  }

  function initialize() {
    initialized = true;
    renderVersion++;
    unavailable.clear();
    showGame();
    restoreRounds();
    if (history.length === total) showResults({ moveFocus: false });
    else drawRound();
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function picture(image, alt) {
    const img = element('img');
    img.alt = alt;
    img.width = 1448;
    img.height = 1086;
    img.src = image.path;
    return img;
  }

  async function drawRound({ focus = false } = {}) {
    locked = true;
    const version = ++renderVersion;
    $('round').textContent = `${history.length + 1} / ${total}`;
    $('progress').value = history.length;
    $('retry').hidden = true;
    $('reload-explorer').hidden = true;
    $('choices').replaceChildren();
    $('choices').setAttribute('aria-busy', 'true');
    $('status').textContent = '正在載入圖片';
    let replaced = false;

    // 兩張都可顯示才開放選擇。失敗的圖片本次先排除，避免影響計分。
    while (true) {
      const pair = nextPair(images.filter(image => !unavailable.has(image.id)), history);
      if (!pair) {
        $('status').textContent = '目前無法載入足夠的圖片。請確認本機圖片目錄可存取後重試。';
        $('retry').hidden = false;
        $('choices').setAttribute('aria-busy', 'false');
        if (focus) $('retry').focus();
        return;
      }
      const pictures = pair.map(image => picture(image, ''));
      const outcomes = await Promise.allSettled(pictures.map(img => img.decode()));
      if (version !== renderVersion) return;
      outcomes.forEach((outcome, index) => {
        if (outcome.status === 'rejected') unavailable.add(pair[index].id);
      });
      if (outcomes.some(outcome => outcome.status === 'rejected')) {
        replaced = true;
        $('status').textContent = '部分圖片無法載入，正在尋找可用的比較圖片';
        continue;
      }

      const options = pictures.map((img, index) => {
        const button = element('button', 'option');
        button.type = 'button';
        button.setAttribute('aria-label', index === 0 ? '選擇左圖' : '選擇右圖');
        const check = element('span', 'check', '✓');
        check.setAttribute('aria-hidden', 'true');
        button.append(img, check);
        button.addEventListener('click', () => select(pair, index, options));
        return button;
      });
      $('choices').replaceChildren(...options);
      $('choices').setAttribute('aria-busy', 'false');
      $('status').textContent = replaced ? '已換上可用的比較圖片，請點選其中一張。' : instruction;
      locked = false;
      if (focus) options[0].focus({ preventScroll: true });
      return;
    }
  }

  function select(pair, index, options) {
    if (locked) return;
    locked = true;
    history.push({ pair, choice: pair[index] });
    $('progress').value = history.length;
    const keyboardFocus = options.some(option => option.matches(':focus-visible'));
    options.forEach(option => { option.disabled = true; });
    options[index].classList.add('selected');
    const version = renderVersion;
    const winner = history.length === total ? summarize(history)[0].style : null;
    notifyPlanner(winner ? styles[winner].name : '');
    window.setTimeout(() => {
      if (version !== renderVersion) return;
      if (history.length === total) showResults();
      else drawRound({ focus: keyboardFocus });
    }, reducedMotion.matches ? 0 : 260);
  }

  function renderRecommendation(result, index) {
    const { style, score } = result;
    const profile = styles[style];
    const detail = recommendation(style, history, images);
    const card = element('article', 'result-card');
    const number = element('span', 'ordinal', String(index + 1).padStart(2, '0'));
    number.setAttribute('aria-label', `第 ${index + 1} 名`);
    const visual = element('div', 'result-visual');
    const img = picture(detail.representative, detail.representative.name + '室內設計');
    img.addEventListener('error', () => {
      visual.replaceChildren(element('span', 'image-error', '代表圖片暫時無法載入'));
    }, { once: true });
    visual.append(img);

    const copy = element('div', 'result-copy');
    const heading = element('div', 'result-heading');
    heading.append(element('h2', '', profile.name), element('span', 'score', scoreText(score)));
    const evidence = detail.count
      ? `你選擇的圖片中，有 ${detail.count} 輪包含這個風格。`
      : '這個風格曾出現在比較中，目前沒有選中的圖片可供分析。';
    const features = element('dl', 'features');
    const fields = [
      ['可能喜歡的材質', detail.materials.join('、') || '所選圖片的共同線索不足'],
      ['可能喜歡的色彩', detail.colors.join('、') || '所選圖片的共同線索不足'],
      ['家具與空間建議', [
        detail.furniture.length ? `可參考所選圖片中常見的${detail.furniture.join('、')}。` : '',
        detail.atmosphere.length ? `可延續${detail.atmosphere.join('、')}的氛圍。` : '',
        profile.advice,
      ].join('')],
    ];
    for (const [label, value] of fields) {
      const row = element('div');
      row.append(element('dt', '', label), element('dd', '', value));
      features.append(row);
    }
    copy.append(heading, element('p', 'description', profile.description),
      element('p', 'evidence', evidence), features);
    card.append(number, visual, copy);
    return card;
  }

  function showResults({ moveFocus = true } = {}) {
    const ranking = summarize(history);
    $('recommendations').replaceChildren(
      ...ranking.filter(result => result.score !== null).slice(0, 2).map(renderRecommendation),
    );
    $('game').hidden = true;
    $('results').hidden = false;
    notifyPlanner(styles[ranking[0].style].name);
    if (moveFocus && !plannerStep.classList.contains('hidden')) {
      $('results-title').scrollIntoView({ block: 'nearest' });
      $('results-title').focus({ preventScroll: true });
    }
  }

  function start(event) {
    history.length = 0;
    unavailable.clear();
    showGame();
    notifyPlanner();
    $('game-title').scrollIntoView({ block: 'nearest' });
    drawRound({ focus: event.currentTarget.matches(':focus-visible') });
  }

  $('progress').max = total;
  $('restart').addEventListener('click', start);
  $('retry').addEventListener('click', () => {
    unavailable.clear();
    drawRound({ focus: true });
  });
  plannerStep.addEventListener('show-style-explorer', () => {
    if (!initialized) initialize();
  });
  plannerStep.addEventListener('restore-style-rounds', () => {
    renderVersion++;
    initialized = false;
    if (!plannerStep.classList.contains('hidden')) initialize();
  });
  if (!plannerStep.classList.contains('hidden')) initialize();

  $('game').dataset.ready = 'true';
})();
