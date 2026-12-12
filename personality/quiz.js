const personalityQuiz = (() => {
  const panel = document.getElementById('step2');
  const content = document.getElementById('personalityContent');
  const intro = document.getElementById('personalityIntro');
  const { total, optionKeys, sequence, cleanAnswers, restore, dimensions } = personalityScoring;
  const disclaimer = '本測驗為居家生活需求與空間機能偏好分析，非正式心理人格測驗。實際設備配置須依空間尺寸、水電條件及專業設計評估確認。';
  let quiz = restore();

  function node(tag, className = '', text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function button(label, variant, action) {
    const element = node('button', variant, label);
    element.type = 'button';
    element.addEventListener('click', action);
    return element;
  }

  function commit(next, redraw = true) {
    quiz = next;
    panel.dispatchEvent(new CustomEvent('personality-change', { detail: quiz }));
    if (redraw) {
      paint();
      const title = content.querySelector('[data-personality-focus]') ?? intro.querySelector('h3');
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block: 'nearest' });
    }
  }

  function render(saved) {
    quiz = restore(saved);
    paint();
  }

  function paint() {
    intro.hidden = quiz.screen !== 'intro';
    content.hidden = quiz.screen === 'intro';
    content.replaceChildren();
    if (quiz.screen === 'question') drawQuestion();
    if (quiz.screen === 'result') drawReport(personalityRecommendations.build(quiz.answers));
  }

  intro.querySelector('button').addEventListener('click', () => {
    commit({ ...quiz, screen: 'question' });
  });

  function drawQuestion() {
    const route = sequence(quiz.answers);
    const id = route[quiz.index];
    const [title, prompt, options] = personalityQuestionBank[id];
    const dimension = dimensions.find(item => item.questions.includes(id)) ?? dimensions[0];
    const section = node('section', 'personality-view');
    const meter = node('div', 'personality-meter');
    const current = node('strong', '', `${String(quiz.index + 1).padStart(2, '0')} / ${total}`);
    const progress = node('progress');
    progress.max = total;
    progress.value = Object.keys(quiz.answers).length;
    progress.setAttribute('aria-label', '已完成作答題數');
    meter.append(node('span', '', dimension.title), current, progress);

    const heading = node('h3', '', title);
    heading.tabIndex = -1;
    heading.dataset.personalityFocus = '';
    const field = node('fieldset', 'personality-options');
    field.append(node('legend', '', prompt));
    const actions = node('div', 'personality-actions');
    const next = button(quiz.index === total - 1 ? '查看測驗結果' : '下一題', 'primary-btn', () => {
      if (!quiz.answers[id]) return;
      if (quiz.index === total - 1) {
        if (personalityScoring.score(quiz.answers)) commit({ ...quiz, screen: 'result' });
      } else commit({ ...quiz, index: quiz.index + 1 });
    });
    next.disabled = !quiz.answers[id];

    options.forEach((option, index) => {
      const key = optionKeys[index];
      const card = node('label', 'personality-option scenario-card');
      const control = node('input');
      control.type = 'radio';
      control.name = 'personality-answer';
      control.value = key;
      control.checked = quiz.answers[id] === key;
      card.classList.toggle('selected', control.checked);
      const copy = node('span');
      if (Array.isArray(option)) copy.append(node('strong', '', option[0]), node('span', '', option[1]));
      else copy.textContent = option;
      card.append(control, node('span', 'personality-key', key), copy);
      control.addEventListener('change', () => {
        if (!control.checked) return;
        const answers = cleanAnswers({ ...quiz.answers, [id]: key });
        commit({ ...quiz, answers, confirmed: false }, false);
        for (const label of field.querySelectorAll('label')) {
          label.classList.toggle('selected', label.querySelector('input').checked);
        }
        next.disabled = false;
      });
      field.append(card);
    });

    actions.append(button('上一題', 'secondary-btn', () => {
      if (quiz.index > 0) commit({ ...quiz, index: quiz.index - 1 });
      else commit({ ...quiz, screen: 'intro' });
    }), next);
    section.append(meter, heading, field, actions);
    content.append(section);
  }

  function needsList(result) {
    const list = node('dl', 'personality-needs');
    for (const { label, text } of result.needs) {
      const row = node('div');
      row.append(node('dt', '', label), node('dd', '', text));
      list.append(row);
    }
    return list;
  }

  function deviceCards(items, result) {
    const grid = node('div', 'personality-device-grid');
    const icons = { 空間: '◇', 廚具: '◫', 系統櫃: '▤' };
    for (const item of items) {
      const card = node('article', 'personality-device scenario-card');
      const icon = node('span', 'personality-device-icon', icons[item.group] ?? '↔');
      icon.setAttribute('aria-hidden', 'true');
      const need = item.need ?? result.profile.coreNeeds[{ 空間: 2, 廚具: 1, 系統櫃: 3 }[item.group]];
      card.append(icon, node('h5', '', item.name), node('p', '', item.description),
        node('small', '', need));
      if (item.adjustment) {
        card.append(node('p', 'personality-adjustment', '需調整的辦公配置'),
          node('small', '', item.adjustment));
      }
      grid.append(card);
    }
    return grid;
  }

  function reportBlock(title, ...children) {
    const section = node('section', 'personality-block');
    section.append(node('h4', '', title), ...children);
    return section;
  }

  function drawReport(result) {
    const { profile, breakdown, base, personal, note } = result;
    const report = node('div', 'personality-view');
    const hero = node('div', 'personality-hero');
    const image = node('div', 'personality-image');
    const placeholder = node('div', 'personality-placeholder');
    const mark = node('span', '', '◇');
    mark.setAttribute('aria-hidden', 'true');
    placeholder.append(mark, node('small', '', '人格情境圖預留'));
    image.append(placeholder);
    const picture = new Image();
    picture.alt = `${profile.name}的室內設計情境`;
    picture.addEventListener('load', () => image.replaceChildren(picture), { once: true });
    picture.src = profile.image;
    const copy = node('div');
    const title = node('h3', '', profile.name);
    title.tabIndex = -1;
    title.dataset.personalityFocus = '';
    const badges = node('div', 'chip-group');
    badges.append(...profile.tags.map(tag => node('span', 'chip', tag)));
    copy.append(node('p', 'eyebrow', '你的居家生活人格是'), node('strong', 'personality-code', profile.code),
      title, node('p', '', profile.description), badges);
    hero.append(copy, image);

    const ratios = node('div', 'personality-ratios');
    for (const item of breakdown) {
      const row = node('div', 'personality-ratio');
      const single = item.count === 1;
      const labels = node('div', 'personality-ratio-labels');
      const percent = Math.round(item.a / item.count * 100);
      labels.append(...item.labels.map((label, index) => {
        const suffix = single ? (item.winner === item.codes[index] ? '（選擇）' : '')
          : ` ${index ? 100 - percent : percent}%`;
        return node('span', '', label + suffix);
      }));
      const bar = node('div', 'personality-ratio-track');
      bar.setAttribute('aria-hidden', 'true');
      const left = node('span');
      left.style.width = percent + '%';
      bar.append(left);
      row.append(node('strong', '', item.title), labels, bar,
        node('small', '', single ? '單題選擇' : `作答偏好比例（A ${item.a} 題，B ${item.b} 題）`));
      ratios.append(row);
    }

    const profileNeeds = node('p', '', profile.coreNeeds.join('、') + '。');
    const extras = personal.length ? deviceCards(personal, result)
      : node('p', '', '依純生活分支答案整理需求摘要，硬體配置請參考對應人格的基礎方案。');
    const actions = node('div', 'personality-actions');
    actions.append(
      button('重新測驗', 'secondary-btn', () => commit(restore())),
      button('上一步', 'secondary-btn', () => commit({ ...quiz, screen: 'question', index: total - 1, confirmed: false })),
      button('確認結果並繼續', 'primary-btn', () => {
        commit({ ...quiz, confirmed: true }, false);
        panel.dispatchEvent(new Event('personality-confirm'));
      }),
    );
    report.append(hero, reportBlock('四大生活維度', ratios),
      reportBlock('你的核心生活需求', profileNeeds, needsList(result)),
      reportBlock('專屬空間配置', deviceCards(base, result)),
      reportBlock('個人化機能配置', extras, ...(note ? [node('p', '', note)] : [])),
      actions, node('p', 'personality-disclaimer', disclaimer));
    content.append(report);
  }

  return { render };
})();
