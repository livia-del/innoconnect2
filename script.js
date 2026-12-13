const $ = id => document.getElementById(id);
const draftKey = 'space-for-living-draft';
const panels = [$('step1'), $('step2'), $('step3'), $('step4')];
const basics = $('homeBasics');
const state = {
  step: 1,
  style: '',
  finished: false,
  styleRounds: [],
  personality: personalityScoring.restore(),
};
const nextStepLabel = $('nextBtn').firstChild.nodeValue;

function saveDraft() {
  try {
    sessionStorage.setItem(draftKey, JSON.stringify({
      step: state.step, stepVersion: 6, finished: state.finished,
      ...Object.fromEntries(new FormData(basics)),
      style: state.style, styleRounds: state.styleRounds,
      personalityQuiz: state.personality,
    }));
  } catch {
    // 瀏覽器停用儲存時，仍可在同一頁繼續探索。
  }
}

function restoreDraft() {
  let draft;
  try {
    draft = JSON.parse(sessionStorage.getItem(draftKey));
  } catch {
    return 1;
  }
  if (!draft) return 1;
  for (const control of basics.elements) {
    const value = draft[control.name];
    if (typeof value !== 'string' && typeof value !== 'number') continue;
    const previous = control.value;
    control.value = String(value);
    if (!control.checkValidity() || (control.tagName === 'SELECT' && !control.value)) {
      control.value = previous;
    }
  }
  if (!basics.elements.homeNotes.value && typeof draft.dailyCustomNeeds === 'string') {
    basics.elements.homeNotes.value = draft.dailyCustomNeeds;
  }
  state.styleRounds = Array.isArray(draft.styleRounds) ? draft.styleRounds : [];
  state.style = typeof draft.style === 'string' ? draft.style : '';
  state.personality = personalityScoring.restore(draft.personalityQuiz);
  state.finished = draft.finished === true && state.personality.confirmed;
  $('step3').dataset.styleRounds = JSON.stringify(state.styleRounds);
  const step = Number.isInteger(draft.step) ? Math.max(1, Math.min(panels.length, draft.step)) : 1;
  if (!state.personality.confirmed && step >= 3) return 2;
  if (draft.stepVersion < 5 && step > 1) return state.personality.confirmed ? 3 : 2;
  if (draft.stepVersion < 6 && step === 3 && state.finished) return 4;
  return step;
}

function completedStyle() {
  if (!state.style || !state.styleRounds.length || typeof styleExplorerGame === 'undefined' ||
      typeof styleExplorerData === 'undefined') return '';
  const images = new Map(styleExplorerData.images.map(image => [image.id, image]));
  const rounds = [];
  for (const round of state.styleRounds) {
    if (!Array.isArray(round?.pair) || round.pair.length !== 2) return '';
    const pair = round.pair.map(id => images.get(id));
    if (pair.includes(undefined) || pair[0] === pair[1]) return '';
    const choice = pair.find(image => image.id === round.choice);
    if (!choice) return '';
    rounds.push({ pair, choice });
  }
  const ranked = styleExplorerGame.summarize(rounds).filter(item => item.score !== null);
  const names = ranked.slice(0, 2).map(item => styleExplorerData.styles[item.style].name);
  return names[0] === state.style ? names.join(' × ') : '';
}

function updateNavigation() {
  $('prevBtn').classList.toggle('hidden', state.step === 1);
  $('nextBtn').classList.toggle('hidden', state.step === 2 || state.step === 4);
  $('nextBtn').firstChild.nodeValue = state.step === 3
    ? (state.style ? '查看 3D 空間 ' : '略過風格探索，查看 3D ') : nextStepLabel;
}

function renderSummary() {
  const summary = $('explorationSummary');
  summary.replaceChildren();
  summary.hidden = !state.personality.confirmed || !state.finished;
  if (summary.hidden) return;
  const heading = document.createElement('h4');
  heading.textContent = '探索完成';
  const section = document.createElement('section');
  section.className = 'personality-block';
  section.append(heading);
  const list = document.createElement('dl');
  list.className = 'personality-needs';
  const { area, homeType, occupants, homeNotes } = Object.fromEntries(new FormData(basics));
  const score = personalityScoring.score(state.personality.answers);
  const profile = personalityProfiles[score.code];
  const entries = [
    ['居家生活人格', `${profile.code} ${profile.name}`],
    ['風格偏好', completedStyle()],
    ['房屋室內坪數', area && `${area} 坪`],
    ['住宅類型', homeType],
    ['居住人數', occupants && `${occupants} 人`],
    ['補充說明', homeNotes.trim()],
  ];
  for (const [label, value] of entries) {
    if (!value) continue;
    const row = document.createElement('div');
    const term = document.createElement('dt');
    const detail = document.createElement('dd');
    term.textContent = label;
    detail.textContent = value;
    row.append(term, detail);
    list.append(row);
  }
  section.append(list);
  summary.append(section);
}

function go(step, scroll = true) {
  if (step < 1 || step > panels.length) return;
  if (step >= 3 && !state.personality.confirmed) step = 2;
  if (step === 4 && !state.finished) step = 3;
  state.step = step;
  panels.forEach((panel, index) => {
    const current = index + 1;
    panel.classList.toggle('hidden', current !== step);
    const marker = document.querySelector(`.step[data-step="${current}"]`);
    marker.classList.toggle('active', current === step);
    marker.classList.toggle('complete', current < step);
  });
  $('stepCurrent').textContent = String(step).padStart(2, '0');
  if (step === 2) personalityQuiz.render(state.personality);
  if (step === 3) $('step3').dispatchEvent(new Event('show-style-explorer'));
  if (step === 4) {
    const frame = $('modelFrame');
    if (!frame.getAttribute('src')) frame.src = frame.dataset.src;
    renderSummary();
  }
  updateNavigation();
  saveDraft();
  if (scroll) document.querySelector('.experience').scrollIntoView({ behavior: 'smooth' });
}

const floorPlanInput = $('floorPlan');
const floorPlanStatus = $('floorPlanStatus');
let floorPlanUrl = '';

function setFloorPlan(file) {
  if (floorPlanUrl) URL.revokeObjectURL(floorPlanUrl);
  floorPlanUrl = '';
  $('floorPlanPreview').hidden = true;
  $('modelFloorPlan').hidden = true;
  $('modelFloorPlan').open = false;
  floorPlanStatus.hidden = true;
  for (const id of ['floorPlanImage', 'modelFloorPlanImage']) {
    $(id).hidden = true;
    $(id).removeAttribute('src');
  }
  for (const id of ['floorPlanLink', 'modelFloorPlanLink']) {
    $(id).hidden = true;
    $(id).removeAttribute('href');
  }
  if (!file) return;
  const pdf = file.type === 'application/pdf' || (!file.type && /\.pdf$/i.test(file.name));
  const image = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    (!file.type && /\.(jpe?g|png|webp)$/i.test(file.name));
  floorPlanStatus.hidden = false;
  if (!pdf && !image) {
    floorPlanStatus.textContent = '請選擇 JPG、PNG、WebP 或 PDF 檔案。';
    floorPlanInput.value = '';
    return;
  }
  floorPlanUrl = URL.createObjectURL(file);
  if (pdf) {
    for (const id of ['floorPlanLink', 'modelFloorPlanLink']) {
      $(id).href = floorPlanUrl;
      $(id).hidden = false;
    }
  } else {
    for (const id of ['floorPlanImage', 'modelFloorPlanImage']) {
      $(id).src = floorPlanUrl;
      $(id).hidden = false;
    }
  }
  floorPlanStatus.textContent = `已選擇 ${file.name}`;
  $('floorPlanPreview').hidden = false;
  $('modelFloorPlan').hidden = false;
}

floorPlanInput.addEventListener('change', () => setFloorPlan(floorPlanInput.files[0]));
$('floorPlanImage').addEventListener('error', () => {
  floorPlanInput.value = '';
  setFloorPlan();
  floorPlanStatus.textContent = '這張圖片無法顯示，請選擇其他檔案。';
  floorPlanStatus.hidden = false;
});
$('removeFloorPlan').addEventListener('click', () => {
  floorPlanInput.value = '';
  setFloorPlan();
  floorPlanInput.focus();
});

basics.addEventListener('input', saveDraft);
basics.addEventListener('submit', event => {
  event.preventDefault();
  if (state.step === 1 && basics.reportValidity()) go(2);
});
$('prevBtn').addEventListener('click', () => go(state.step - 1));
$('firstBtn').addEventListener('click', () => {
  history.replaceState(null, '', '#experience');
  go(1);
  $('homeBasicTitle').focus({ preventScroll: true });
});
$('nextBtn').addEventListener('click', () => {
  if (state.step === 1) basics.requestSubmit();
  if (state.step === 3) {
    state.finished = true;
    go(4);
  }
});
$('step3').addEventListener('style-rounds-change', event => {
  const unchanged = state.style === event.detail.style &&
    JSON.stringify(state.styleRounds) === JSON.stringify(event.detail.rounds);
  state.styleRounds = event.detail.rounds;
  state.style = event.detail.style;
  if (!unchanged && state.step !== 4) state.finished = false;
  renderSummary();
  updateNavigation();
  saveDraft();
});
$('step2').addEventListener('personality-change', event => {
  state.personality = event.detail;
  if (!state.personality.confirmed) state.finished = false;
  saveDraft();
});
$('step2').addEventListener('personality-confirm', () => go(3));

function linkedStep() {
  if (location.hash === '#step2') return 2;
  if (location.hash === '#step3') return 3;
  if (['#step4', '#step5', '#step6'].includes(location.hash)) return 4;
  return null;
}
const savedStep = restoreDraft();
const requestedStep = linkedStep();
if (requestedStep) history.replaceState(null, '', '#experience');
go(requestedStep ?? savedStep, Boolean(requestedStep));
window.addEventListener('hashchange', () => {
  const step = linkedStep();
  if (step) go(step);
});

const bookingForm = $('bookingForm');
const bookingDialog = $('bookingDialog');
const bookingNotice = $('bookingNotice');
const bookingDate = $('bookingDate');
const bookingToday = new Date();
bookingDate.min = [
  bookingToday.getFullYear(), String(bookingToday.getMonth() + 1).padStart(2, '0'),
  String(bookingToday.getDate()).padStart(2, '0'),
].join('-');

const bookingButton = $('bookStore');
bookingButton.addEventListener('click', () => bookingDialog.showModal());
$('closeBooking').addEventListener('click', () => bookingDialog.close());
bookingDialog.addEventListener('close', () => {
  bookingForm.reset();
  bookingNotice.hidden = true;
});
bookingForm.addEventListener('input', () => {
  bookingNotice.hidden = true;
});
bookingForm.addEventListener('submit', event => {
  event.preventDefault();
  const store = bookingForm.elements.store.value;
  bookingNotice.textContent = `已完成${store}的示範表單，資料未送出。`;
  bookingNotice.hidden = false;
});
bookingButton.disabled = false;
