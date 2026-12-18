import { spaces, spaceTypes, totals, status, analytics } from './model.js';
import { createStore } from './store.js';

const $ = (id) => document.getElementById(id);
const paths = {
  sprout: '<path d="M7 20h10M12 20v-7M12 15C6 15 4 12 4 8c5 0 8 2 8 7ZM12 13c0-5 3-8 8-8 0 5-3 8-8 8Z"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  'arrow-right': '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  'arrow-down': '<path d="M12 4v15m-6-6 6 6 6-6"/>',
  door: '<path d="M4 21h16M7 21V5l10-2v18m-4-8h.01"/>',
  sofa: '<path d="M5 13V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v5M5 18v2m14-2v2M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3z"/>',
  leaf: '<path d="M5 20c4-5 6-8 11-11m-9 8c-5-6 1-12 13-13 0 10-3 15-13 13Z"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 19v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-14a3 3 0 0 1 0 6m1 2a4 4 0 0 1 3 4v2"/>',
};
const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
document.querySelectorAll('[data-icon]').forEach((element) => {
  element.innerHTML = icon(element.dataset.icon);
});
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value) => String(value).replace(/[&<>"']/g, (char) => entities[char]);
const options =
  '<option value="">選択してください</option>' +
  spaceTypes.map((type) => `<option value="${type}">${spaces[type].name}</option>`).join('');
for (const select of document.querySelectorAll('select[name=used],select[name=wanted],select[name=type]')) {
  select.innerHTML = options;
}
$('add-form').elements.type.value = 'private';

let store;
let containers = [];
let surveys = [];
let preference;
let availability = 'loading';
let cached = false;
let analyticsState = 'loading';
let authenticated = false;
let unsubscribeSurveys;
const countFor = (type) => totals(containers.filter((item) => item.type === type));
const spaceIcon = (type) => `<span class="space-icon ${type}">${icon(spaces[type].icon)}</span>`;
const meter = (occupied, capacity) =>
  `<div class="meter" aria-hidden="true"><span style="width:${capacity ? (occupied / capacity) * 100 : 0}%"></span></div>`;

function badge(capacity, occupied) {
  const [label, variant] = status(capacity, occupied);
  return `<span class="badge ${variant}">${label}</span>`;
}

function message(id, text, error = false) {
  const element = $(id);
  element.textContent = text;
  element.classList.toggle('error', error);
}

function publicView() {
  if (availability !== 'ready') {
    const failed = availability === 'error';
    message(
      'freshness',
      failed ? '空き状況を取得できませんでした。再読み込みしてください。' : '読み込み中…',
      failed,
    );
    $('overview').replaceChildren();
    $('space-cards').replaceChildren();
  } else {
    const { capacity, occupied } = totals(containers);
    const latest = Math.max(0, ...containers.map((item) => item.updatedAt));
    const mode = store.demo ? 'デモモード' : cached ? '保存済みの情報' : 'リアルタイム';
    const time = latest
      ? new Intl.DateTimeFormat('ja-JP', { dateStyle: 'short', timeStyle: 'short' }).format(latest)
      : '';
    message('freshness', [mode, time && '最終更新 ' + time].filter(Boolean).join(' · '));
    $('overview').innerHTML = `<div class="overview">${icon('users')} <strong>施設全体</strong><span>利用中 ${occupied} / ${capacity} 人</span>${badge(capacity, occupied)}</div>`;
    $('space-cards').innerHTML = spaceTypes
      .map((type) => {
        const { capacity, occupied } = countFor(type);
        const space = spaces[type];
        return `<article class="card">
          <div class="card-head"><div class="card-name">${spaceIcon(type)}<h3>${space.name}</h3></div>${badge(capacity, occupied)}</div>
          <p>${space.description}</p>
          ${meter(occupied, capacity)}
          <div class="card-bottom"><span>空き ${capacity - occupied} / ${capacity} 席</span><button class="text-button" data-detail="${type}">空間の詳細 ${icon('arrow-right')}</button></div>
        </article>`;
      })
      .join('');
  }
  renderRecommendation();
}

function renderRecommendation() {
  if (!preference) return;
  const { capacity, occupied } = countFor(preference);
  let note = '現在の空き状況は確認できません。';
  if (availability === 'ready') {
    note =
      capacity > occupied
        ? `現在 ${capacity - occupied} 席空いています。`
        : `現在${status(capacity, occupied)[0]}です。`;
    if (capacity <= occupied) {
      const alternative = spaceTypes.find((type) => {
        const counts = countFor(type);
        return type !== preference && counts.capacity > counts.occupied;
      });
      if (alternative) note += `${spaces[alternative].name}には空きがあります。`;
    }
  }
  $('recommendation').innerHTML = `<div class="result">
    <strong>${spaces[preference].name}</strong>
    <p>${spaces[preference].description} ${note}</p>
    <button class="text-button" data-detail="${preference}">空間の詳細 ${icon('arrow-right')}</button>
  </div>`;
}

$('preferences').innerHTML = spaceTypes
  .map((type) => `<button class="choice" aria-pressed="false" data-preference="${type}">${spaceIcon(type)}${spaces[type].wish}</button>`)
  .join('');
$('plan').innerHTML = spaceTypes
  .map((type) => `<button class="${type}" data-plan="${type}" aria-pressed="false">${icon(spaces[type].icon)}${spaces[type].name}</button>`)
  .join('');

function renderFacility(type) {
  document.querySelectorAll('[data-plan]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.plan === type));
  });
  const labels = ['設備', '音', '光', '視線', 'プライバシー'];
  const features = labels.map((label, index) => `<dt>${label}</dt><dd>${spaces[type].features[index]}</dd>`).join('');
  const photo = type === 'private'
    ? '<figure class="interior"><img src="./assets/interior.webp" alt="木の仕切りとセージグリーンの一人掛けチェアがある半個室" loading="lazy"><figcaption>半個室の内装イメージ</figcaption></figure>'
    : '';
  $('facility-detail').innerHTML = `<h3 tabindex="-1">${spaces[type].name}</h3><dl>${features}</dl>${photo}`;
}
renderFacility('private');

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.preference) {
    preference = button.dataset.preference;
    document.querySelectorAll('[data-preference]').forEach((choice) => {
      choice.setAttribute('aria-pressed', String(choice === button));
    });
    renderRecommendation();
  }
  if (button.dataset.plan) renderFacility(button.dataset.plan);
  if (button.dataset.detail) {
    renderFacility(button.dataset.detail);
    location.hash = 'facility';
    $('facility').scrollIntoView();
    $('facility-detail').querySelector('h3').focus({ preventScroll: true });
  }
});

function route() {
  const admin = location.hash === '#admin';
  $('visitor').hidden = admin;
  $('admin').hidden = !admin;
  if (admin) window.scrollTo(0, 0);
  else if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
window.addEventListener('hashchange', route);
route();

function renderContainers() {
  if (!authenticated) return;
  if (availability !== 'ready') {
    $('container-list').textContent =
      availability === 'error' ? '一覧を取得できませんでした。' : '読み込み中…';
    return;
  }
  const previous = [...$('container-list').querySelectorAll('form')];
  const drafts = new Map(
    previous
      .filter((form) => form.dataset.dirty)
      .map((form) => [form.dataset.id, form.elements.occupied.value]),
  );
  const focused = document.activeElement.closest('form[data-id]')?.dataset.id;
  $('container-list').innerHTML = containers.length
    ? containers.map((item) => `<div class="container-row">
        <strong>${spaces[item.type].name} <small>定員 ${item.capacity} 人 · 利用中 ${item.occupied} 人</small><small class="container-code">ID ${escape(item.id)}</small></strong>
        <form class="occupancy-form" data-id="${escape(item.id)}">
          <label>利用人数<input aria-label="${spaces[item.type].name}の利用人数" name="occupied" type="number" min="0" max="${item.capacity}" required value="${item.occupied}"></label><button class="btn outline">保存</button>
        </form>
        <button class="btn danger" data-remove="${escape(item.id)}">削除</button>
      </div>`).join('')
    : '<p>コンテナが登録されていません。</p>';
  for (const form of $('container-list').querySelectorAll('form')) {
    if (drafts.has(form.dataset.id)) {
      form.elements.occupied.value = drafts.get(form.dataset.id);
      form.dataset.dirty = 'yes';
    }
    if (focused === form.dataset.id) form.elements.occupied.focus({ preventScroll: true });
  }
}

function renderAnalytics() {
  if (!authenticated) return;
  if (analyticsState !== 'ready') {
    $('analytics').textContent =
      analyticsState === 'error' ? 'アンケートを取得できませんでした。' : '集計中…';
    return;
  }
  const { count, demand, average, expand } = analytics(surveys, containers);
  let advice = '現在の回答と利用状況では、増設候補はありません。';
  if (count < 5) advice = '回答が5件に達すると、増設候補を判定します。';
  else if (availability !== 'ready') advice = '施設の空き状況を取得すると、増設候補を判定します。';
  else if (expand.length) advice = `${expand.map((type) => spaces[type].name).join('・')}の増設を検討してください。`;
  const chart = spaceTypes
    .map((type) => `<li><span>${spaces[type].name}</span>${meter(demand[type], count)}<strong>${demand[type]} 件</strong></li>`)
    .join('');
  $('analytics').innerHTML = `<p>回答 ${count} 件 · 過ごしやすさの平均 ${average} / 5</p>
    <ul class="chart">${chart}</ul>
    <div class="result"><strong>増設提案</strong><p>${advice}</p></div>`;
}

async function action(button, target, operation, success) {
  button.disabled = true;
  message(target, '処理中…');
  try {
    await operation();
    message(target, success);
  } catch (error) {
    const known = !error.code && error.message && /[ぁ-んァ-ン一-龯]/.test(error.message);
    message(
      target,
      known ? error.message : '処理に失敗しました。入力や接続状況を確認して、もう一度お試しください。',
      true,
    );
  } finally {
    button.disabled = false;
  }
}

$('survey-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const { used, wanted, rating } = Object.fromEntries(new FormData(form));
  action(event.submitter, 'survey-status', async () => {
    await store.answer({ used, wanted, rating: Number(rating) });
    form.reset();
  }, '回答を受け付けました。ご協力ありがとうございます。');
});

$('login-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const { email, password } = Object.fromEntries(new FormData(form));
  action(event.submitter, 'admin-status', async () => {
    await store.login(email, password);
    form.reset();
  }, 'ログインしました。');
});

$('demo-login').onclick = (event) =>
  action(event.currentTarget, 'admin-status', () => store.login(), 'ログインしました。');
$('sign-out').onclick = (event) =>
  action(event.currentTarget, 'admin-status', () => store.logout(), 'ログアウトしました。');

$('container-list').addEventListener('input', (event) => {
  const form = event.target.closest('form');
  if (form) form.dataset.dirty = 'yes';
});

$('container-list').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const occupied = form.elements.occupied.valueAsNumber;
  delete form.dataset.dirty;
  action(event.submitter, 'admin-status', () => store.setOccupied(form.dataset.id, occupied), '利用人数を更新しました。');
});

$('container-list').addEventListener('click', (event) => {
  const button = event.target.closest('[data-remove]');
  if (!button) return;
  const item = containers.find((container) => container.id === button.dataset.remove);
  if (!item) return;
  if (item.occupied > 0) {
    message('admin-status', '利用人数を 0 人にしてから削除してください。', true);
    $('admin-status').focus();
    return;
  }
  if (window.confirm(`${spaces[item.type].name}のコンテナを削除しますか？`)) {
    action(button, 'admin-status', () => store.remove(item.id), 'コンテナを削除しました。');
  }
});

$('add-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const { type, capacity } = event.target.elements;
  action(event.submitter, 'admin-status', () => store.add(type.value, capacity.valueAsNumber), 'コンテナを追加しました。');
});

$('reset-demo').onclick = (event) => {
  if (window.confirm('このブラウザーのデモデータを初期状態に戻しますか？')) {
    $('container-list').querySelectorAll('form').forEach((form) => delete form.dataset.dirty);
    action(event.currentTarget, 'admin-status', () => store.reset(), 'デモデータを初期状態に戻しました。');
  }
};

try {
  const surveyButton = $('survey-form').querySelector('button');
  surveyButton.disabled = true;
  store = await createStore();
  surveyButton.disabled = false;
  message(
    'admin-mode',
    store.demo ? 'デモモード · データはこのブラウザーに保存されます。' : 'Firebase 接続モード',
  );
  $('demo-login').hidden = !store.demo;
  $('login-form').hidden = store.demo;
  $('reset-panel').hidden = !store.demo;
  store.containers(
    (data, fromCache = false) => {
      containers = data;
      cached = fromCache;
      availability = 'ready';
      publicView();
      renderContainers();
      renderAnalytics();
    },
    () => {
      availability = 'error';
      publicView();
      renderContainers();
      renderAnalytics();
    },
  );
  store.auth(
    (isAdmin) => {
      unsubscribeSurveys?.();
      surveys = [];
      analyticsState = 'loading';
      authenticated = isAdmin;
      $('admin-login').hidden = isAdmin;
      $('admin-dashboard').hidden = !isAdmin;
      if (!isAdmin) {
        $('container-list').replaceChildren();
        $('analytics').replaceChildren();
        return;
      }
      renderContainers();
      renderAnalytics();
      unsubscribeSurveys = store.surveys(
        (data) => {
          surveys = data;
          analyticsState = 'ready';
          renderAnalytics();
        },
        () => {
          analyticsState = 'error';
          renderAnalytics();
        },
      );
    },
    () => message('admin-status', 'ログイン状態を確認できませんでした。', true),
  );
} catch {
  availability = 'error';
  publicView();
  message('survey-status', '接続またはブラウザーの保存設定を確認してください。', true);
  message('admin-status', '管理機能を初期化できませんでした。', true);
}
