import {
  analytics,
  availableSlots,
  canRemoveRoom,
  roomId,
  roomStatus,
  spaceFor,
  spaces,
  spaceTypes,
  status,
  totals,
} from './model.js';
import { createStore } from './store.js';
import { subscribeLocation } from './site-selection.js';

const $ = (id) => document.getElementById(id);
const paths = {
  sprout: '<path d="M7 20h10M12 20v-7M12 15C6 15 4 12 4 8c5 0 8 2 8 7ZM12 13c0-5 3-8 8-8 0 5-3 8-8 8Z"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  'arrow-right': '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  'arrow-down': '<path d="M12 4v15m-6-6 6 6 6-6"/>',
  bed: '<path d="M3 19V6m18 13V12a2 2 0 0 0-2-2h-8v6m-8 0h18M3 10h5a3 3 0 0 1 3 3v3"/>',
  animal: '<path d="M4 13V5l5 4h6l5-4v8a8 8 0 0 1-16 0Zm4 0h.01m8 0h.01M11 16l1 1 1-1"/>',
  study: '<path d="M4 5h5a3 3 0 0 1 3 3v12a3 3 0 0 0-3-3H4zm16 0h-5a3 3 0 0 0-3 3v12a3 3 0 0 1 3-3h5z"/>',
  exercise: '<path d="M3 9v6m4-9v12m10-12v12m4-9v6M7 12h10"/>',
  cushion: '<path d="M5 5c2 1 12 1 14 0-1 2-1 12 0 14-2-1-12-1-14 0 1-2 1-12 0-14Z"/><path d="M8 8c2 1 6 1 8 0m-8 8c2-1 6-1 8 0"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 19v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-14a3 3 0 0 1 0 6m1 2a4 4 0 0 1 3 4v2"/>',
};
const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
document.querySelectorAll('[data-icon]').forEach((element) => {
  element.innerHTML = icon(element.dataset.icon);
});
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value) => String(value).replace(/[&<>"']/g, (char) => entities[char]);
const addForm = $('add-form');
const surveyForm = $('survey-form');
const loginForm = $('login-form');
const surveyButton = surveyForm.querySelector('button');
const addButton = addForm.querySelector('button');
const roomTypeOptions =
  '<option value="">選択してください</option>' +
  spaceTypes.map((type) => `<option value="${type}">${spaces[type].name}</option>`).join('');
addForm.elements.type.innerHTML =
  roomTypeOptions + '<option value="custom">名前をつけた部屋</option>';
addForm.elements.type.value = spaceTypes[0];
surveyForm.elements.used.innerHTML =
  roomTypeOptions + '<option value="custom">名前をつけた部屋</option>';
surveyForm.elements.wanted.innerHTML =
  roomTypeOptions + '<option value="other">ほかの部屋を提案する</option>';

function toggleField(id, field, shown) {
  $(id).hidden = !shown;
  field.disabled = !shown;
  field.required = shown;
}

function syncIdeaField() {
  toggleField('survey-idea-field', surveyForm.elements.idea, surveyForm.elements.wanted.value === 'other');
}

function syncRoomLabelField() {
  toggleField('room-label-field', addForm.elements.label, addForm.elements.type.value === 'custom');
}

surveyForm.elements.wanted.addEventListener('change', syncIdeaField);
addForm.elements.type.addEventListener('change', syncRoomLabelField);
syncIdeaField();
syncRoomLabelField();

let activeSite;
let containers = [];
let surveys = [];
let preference;
let selectedRoomId;
let availability = 'loading';
let cached = false;
let analyticsState = 'loading';
let authenticated = false;
const roomsOfType = (type) => containers.filter((room) => room.type === type);
const countFor = (type) => totals(roomsOfType(type));

const slotPosition = ({ level, column }) => `${level + 1}階 ${column + 1}番`;
const roomPosition = (room) => slotPosition(room);
const roomsInOrder = () => [...containers].sort((a, b) => a.level - b.level || a.column - b.column);

const spaceIcon = (type, space = spaces[type]) =>
  `<span class="space-icon ${type}">${icon(space.icon)}</span>`;
const meter = (occupied, capacity) =>
  `<div class="meter" aria-hidden="true"><span style="width:${capacity ? (occupied / capacity) * 100 : 0}%"></span></div>`;

function badge(capacity, occupied) {
  const [label, variant] = status(capacity, occupied);
  return `<span class="badge ${variant}">${label}</span>`;
}

function message(id, text, error = false) {
  const element = $(id);
  if (element.textContent !== text) element.textContent = text;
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
    message('location-availability', failed ? '空き状況を取得できませんでした。' : '空き状況を読み込み中…', failed);
    $('overview').replaceChildren();
    $('space-cards').replaceChildren();
  } else {
    const { capacity, occupied } = totals(containers);
    const { location, store } = activeSite;
    const latest = Math.max(0, ...containers.map((item) => item.updatedAt));
    const mode = store.demo ? 'デモモード' : cached ? '保存済みの情報' : 'リアルタイム';
    const count = `空き ${capacity - occupied} / ${capacity} 室`;
    const time = latest
      ? new Intl.DateTimeFormat('ja-JP', { dateStyle: 'short', timeStyle: 'short' }).format(latest)
      : '';
    message('freshness', [mode, time && '最終更新 ' + time].filter(Boolean).join(' · '));
    message('location-availability', `${mode} · ${count}`);
    $('overview').innerHTML = `<div class="overview">${icon('users')} <strong>${escape(location.name)}</strong><span>${count} · 利用中 ${occupied} 室</span>${badge(capacity, occupied)}</div>`;
    renderAvailabilityCards();
  }
  renderRecommendation();
  renderPlan();
}

function detailButton(type, customName) {
  const name = customName ? ` data-custom-name="${escape(customName)}"` : '';
  return `<button type="button" class="text-button" data-detail="${type}"${name}>部屋の詳細 ${icon('arrow-right')}</button>`;
}

function availabilityCard(type, space, rooms) {
  const { capacity, occupied } = totals(rooms);
  const photo = space.photo
    ? `<img class="room-card-image" src="./assets/${escape(space.photo)}" alt="${escape(space.photoAlt)}">`
    : '';
  return `<article class="card">
    <div class="card-head">
      <div class="card-name">${spaceIcon(type, space)}<h3>${escape(space.name)}</h3></div>
      ${badge(capacity, occupied)}
    </div>
    ${photo}
    <p>${space.description}</p>
    ${meter(occupied, capacity)}
    <div class="card-bottom">
      <span>空き ${capacity - occupied} / ${capacity} 室</span>
      ${capacity ? detailButton(type, type === 'custom' ? space.name : undefined) : ''}
    </div>
  </article>`;
}

function renderAvailabilityCards() {
  const installedCustomRooms = new Map();
  for (const room of roomsOfType('custom')) {
    if (!installedCustomRooms.has(room.label)) installedCustomRooms.set(room.label, []);
    installedCustomRooms.get(room.label).push(room);
  }
  const cards = spaceTypes.map((type) => availabilityCard(type, spaces[type], roomsOfType(type)));
  for (const rooms of installedCustomRooms.values()) {
    cards.push(availabilityCard('custom', spaceFor(rooms[0]), rooms));
  }
  $('space-cards').innerHTML = cards.join('');
}

function renderRecommendation() {
  if (!preference) return;
  const { capacity, occupied } = countFor(preference);
  let note = '現在の空き状況は確認できません。';
  if (availability === 'ready') {
    note =
      capacity > occupied
        ? `現在 ${capacity - occupied} 室空いています。`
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
    ${availability === 'ready' && capacity ? detailButton(preference) : ''}
  </div>`;
}

$('preferences').innerHTML = spaceTypes
  .map((type) => `<button class="choice" aria-pressed="false" data-preference="${type}">${spaceIcon(type)}${spaces[type].wish}</button>`)
  .join('');
function planRoomButton(room, firstColumn) {
  const space = spaceFor(room);
  const [label] = roomStatus(room.occupied);
  const typeClass = spaceTypes.includes(room.type) ? room.type : 'custom';
  const access = room.level ? '、階段で上がる' : '';
  return `<button type="button" class="plan-room ${typeClass} ${room.occupied ? 'occupied' : 'available'}"
    style="grid-column:${room.column - firstColumn + 1};grid-row:${2 - room.level}"
    data-plan="${escape(room.id)}" aria-controls="facility-detail" aria-pressed="${room.id === selectedRoomId}"
    aria-label="${roomPosition(room)}、${escape(space.name)}、${label}${access}">
    <span class="plan-room-number">${roomPosition(room)}</span>
    ${room.level ? '<span class="plan-steps" aria-hidden="true">階段</span>' : ''}
    ${icon(space.icon)}
    <span class="plan-room-name">${escape(space.name)}</span>
    <span class="plan-room-status">${label}</span>
  </button>`;
}

function renderPlan() {
  const plan = $('plan');
  if (availability !== 'ready' || !containers.length) {
    const note = availability === 'loading'
      ? '配置を読み込み中…'
      : availability === 'error'
        ? '配置を取得できませんでした。'
        : '表示できる部屋がありません。';
    selectedRoomId = undefined;
    plan.innerHTML = `<p class="plan-empty">${note}</p>`;
    renderFacility();
    return;
  }
  const active = document.activeElement.closest('[data-plan]')?.dataset.plan;
  const scroll = plan.scrollLeft;
  const rooms = roomsInOrder();
  const selected = rooms.find((room) => room.id === selectedRoomId) ?? rooms[0];
  selectedRoomId = selected.id;
  const columns = rooms.map((room) => room.column);
  const firstColumn = Math.min(...columns);
  const columnCount = Math.max(...columns) - firstColumn + 1;
  const hasUpper = rooms.some((room) => room.level === 1);
  plan.innerHTML = `<div class="elevation-grid${hasUpper ? ' has-upper' : ''}" style="--column-count:${columnCount}"
    role="group" aria-label="個室の配置図">
    ${rooms.map((room) => planRoomButton(room, firstColumn)).join('')}
    <div class="plan-walkway"><span class="plan-entrance">入口 →</span><span class="plan-corridor-label">共用通路</span></div>
  </div>`;
  plan.scrollLeft = scroll;
  if (active) {
    const buttons = [...plan.querySelectorAll('[data-plan]')];
    const restore = buttons.find((button) => button.dataset.plan === active);
    (restore ?? buttons[0]).focus({ preventScroll: true });
  }
  renderFacility(selected);
}

function renderFacility(room) {
  const detail = $('facility-detail');
  if (!room) {
    detail.innerHTML = '<h3 tabindex="-1">部屋の詳細</h3><p>部屋が表示されると、設備や過ごし方を確認できます。</p>';
    return;
  }
  const space = spaceFor(room);
  const [label, variant] = roomStatus(room.occupied);
  const labels = ['設備', '音', '光', '視線', 'プライバシー'];
  const features = labels
    .map((key, index) => `<dt>${key}</dt><dd>${escape(space.features[index])}</dd>`)
    .join('');
  const photo = space.photo
    ? `<figure class="interior">
      <img src="./assets/${escape(space.photo)}" alt="${escape(space.photoAlt)}" loading="lazy">
      <figcaption>${escape(space.name)}の内装イメージ</figcaption>
    </figure>`
    : '';
  detail.innerHTML = `<div class="detail-head">
    <h3 tabindex="-1">${escape(space.name)}</h3>
    <span class="badge ${variant}">${label}</span>
  </div>
  <p class="detail-room-number">${roomPosition(room)} · 一人用${room.level ? ' · 階段を利用' : ''}</p>
  ${photo}
  <dl>${features}</dl>`;
}

function selectRoom(room) {
  selectedRoomId = room.id;
  $('plan').querySelectorAll('[data-plan]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.plan === room.id));
  });
  renderFacility(room);
}

renderPlan();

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
  if (button.dataset.plan) {
    const room = containers.find((item) => item.id === button.dataset.plan);
    if (room) selectRoom(room);
  }
  if (button.dataset.detail) {
    const rooms = roomsOfType(button.dataset.detail).filter(
      (item) => !button.dataset.customName || spaceFor(item).name === button.dataset.customName,
    );
    const room = rooms.find((item) => !item.occupied) ?? rooms[0];
    if (!room) return;
    selectRoom(room);
    const selected = [...$('plan').querySelectorAll('[data-plan]')]
      .find((planButton) => planButton.dataset.plan === room.id);
    selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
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

function renderPlacement() {
  const select = addForm.elements.slot;
  const previous = select.value;
  const slots = availability === 'ready' ? availableSlots(containers) : [];
  select.innerHTML = slots.length
    ? slots.map((slot) => `<option value="${roomId(slot.level, slot.column)}">
        ${slot.level ? '上に重ねる' : containers.length ? '横につなぐ' : '最初の部屋'} · ${slotPosition(slot)}
      </option>`).join('')
    : '<option value="">接続できる位置がありません</option>';
  if (slots.some((slot) => roomId(slot.level, slot.column) === previous)) select.value = previous;
  select.disabled = !slots.length;
  addButton.disabled = !slots.length || activeSite.pending.has(addButton);
}

function renderContainers() {
  if (!authenticated) return;
  renderPlacement();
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
    ? roomsInOrder().map((item) => `<div class="container-row">
        <strong>${escape(spaceFor(item).name)} <small>${roomPosition(item)} · ${roomStatus(item.occupied)[0]}</small></strong>
        <form class="occupancy-form" data-id="${escape(item.id)}">
          <label>利用状況
            <select name="occupied">
              <option value="0"${item.occupied === 0 ? ' selected' : ''}>空き</option>
              <option value="1"${item.occupied === 1 ? ' selected' : ''}>利用中</option>
            </select>
          </label>
          <button class="btn outline">保存</button>
        </form>
        <button class="btn danger" data-remove="${escape(item.id)}">削除</button>
      </div>`).join('')
    : '<p>部屋が登録されていません。</p>';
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
  const { count, demand, average, expand, ideas } = analytics(surveys, containers);
  let advice = '現在の回答と利用状況では、増設候補はありません。';
  if (count < 5) advice = '回答が5件に達すると、増設候補を判定します。';
  else if (availability !== 'ready') advice = '施設の空き状況を取得すると、増設候補を判定します。';
  else if (expand.length) advice = `${expand.map((type) => spaces[type].name).join('・')}の増設を検討してください。`;
  const chart = spaceTypes
    .map((type) => `<li><span>${spaces[type].name}</span>${meter(demand[type], count)}<strong>${demand[type]} 件</strong></li>`)
    .join('');
  const suggestions = ideas.length
    ? `<ul class="idea-list">${ideas.map(({ label, count: votes }) => `<li>
        <span>${escape(label)} <strong>${votes} 件</strong></span>
        <button type="button" class="btn outline" data-room-idea="${escape(label)}">この案で追加</button>
      </li>`).join('')}</ul>`
    : '<p>新しい部屋の提案はまだありません。</p>';
  $('analytics').innerHTML = `<p>回答 ${count} 件 · 過ごしやすさの平均 ${average} / 5</p>
    <ul class="chart">${chart}</ul>
    <div class="result"><strong>増設提案</strong><p>${advice}</p></div>
    <div class="result"><strong>新しい部屋の提案</strong>${suggestions}</div>`;
}

async function action(button, target, operation, success, onSuccess) {
  const context = activeSite;
  if (!context?.store || context.pending.has(button)) return;
  context.pending.add(button);
  button.disabled = true;
  message(target, '処理中…');
  try {
    await operation(context.store);
    if (activeSite !== context) return;
    onSuccess?.();
    message(target, success);
  } catch (error) {
    if (activeSite !== context) return;
    const known = !error.code && error.message && /[ぁ-んァ-ン一-龯]/.test(error.message);
    message(
      target,
      known ? error.message : '処理に失敗しました。入力や接続状況を確認して、もう一度お試しください。',
      true,
    );
  } finally {
    context.pending.delete(button);
    if (activeSite === context) {
      if (button === addButton) renderPlacement();
      else button.disabled = false;
    }
  }
}

surveyForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const { used, wanted, rating, idea } = Object.fromEntries(new FormData(surveyForm));
  const answer = { used, wanted, rating: Number(rating) };
  if (wanted === 'other') answer.idea = idea.trim();
  action(
    event.submitter ?? surveyButton,
    'survey-status',
    (store) => store.answer(answer),
    '回答を受け付けました。ご協力ありがとうございます。',
    () => {
      surveyForm.reset();
      syncIdeaField();
    },
  );
});

loginForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const { email, password } = Object.fromEntries(new FormData(loginForm));
  action(
    event.submitter ?? loginForm.querySelector('button'),
    'admin-status',
    (store) => store.login(email, password),
    'ログインしました。',
    () => loginForm.reset(),
  );
});

$('demo-login').onclick = (event) =>
  action(event.currentTarget, 'admin-status', (store) => store.login(), 'ログインしました。');
$('sign-out').onclick = (event) =>
  action(event.currentTarget, 'admin-status', (store) => store.logout(), 'ログアウトしました。');

$('container-list').addEventListener('input', (event) => {
  const form = event.target.closest('form');
  if (form) form.dataset.dirty = 'yes';
});

$('container-list').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const occupied = Number(form.elements.occupied.value);
  delete form.dataset.dirty;
  action(event.submitter ?? form.querySelector('button'), 'admin-status', (store) => store.setOccupied(form.dataset.id, occupied), '部屋の利用状況を更新しました。');
});

$('container-list').addEventListener('click', (event) => {
  const button = event.target.closest('[data-remove]');
  if (!button) return;
  const item = containers.find((container) => container.id === button.dataset.remove);
  if (!item) return;
  if (item.occupied > 0) {
    message('admin-status', '利用状況を「空き」にしてから削除してください。', true);
    $('admin-status').focus();
    return;
  }
  if (!canRemoveRoom(containers, item)) {
    message('admin-status', 'この部屋はほかの部屋と接続しているため、先に上の部屋や端の部屋を外してください。', true);
    $('admin-status').focus();
    return;
  }
  if (window.confirm(`${roomPosition(item)}（${spaceFor(item).name}）を削除しますか？`)) {
    action(button, 'admin-status', (store) => store.remove(item.id), '部屋を削除しました。');
  }
});

$('analytics').addEventListener('click', (event) => {
  const button = event.target.closest('[data-room-idea]');
  if (!button) return;
  addForm.elements.type.value = 'custom';
  addForm.elements.label.value = button.dataset.roomIdea;
  syncRoomLabelField();
  addForm.elements.label.focus();
});

addForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const { type, slot, label } = addForm.elements;
  const placement = availableSlots(containers).find(({ level, column }) => roomId(level, column) === slot.value);
  if (!placement) {
    message('admin-status', '接続できる位置を選んでください。', true);
    return;
  }
  const roomType = type.value;
  const roomLabel = roomType === 'custom' ? label.value.trim() : '';
  action(
    event.submitter ?? addButton,
    'admin-status',
    (store) => store.add(roomType, placement, roomLabel),
    '部屋を追加しました。',
    () => { label.value = ''; },
  );
});

$('reset-demo').onclick = (event) => {
  const siteName = activeSite.location.name;
  if (window.confirm(`${siteName}のデモデータを初期状態に戻しますか？`)) {
    $('container-list').querySelectorAll('form').forEach((form) => delete form.dataset.dirty);
    action(event.currentTarget, 'admin-status', (store) => store.reset(), 'デモデータを初期状態に戻しました。');
  }
};

function stopSurveys(context) {
  const subscription = context.surveySubscription;
  context.surveySubscription = null;
  subscription?.stop?.();
}

function stopSite(context) {
  if (!context) return;
  stopSurveys(context);
  context.stopContainers?.();
  context.stopAuth?.();
  context.store?.dispose?.();
}

function refreshSite() {
  publicView();
  renderContainers();
  renderAnalytics();
}

function resetSiteView(location) {
  containers = [];
  surveys = [];
  selectedRoomId = undefined;
  availability = 'loading';
  cached = false;
  analyticsState = 'loading';
  authenticated = false;
  $('plan').scrollLeft = 0;

  for (const id of ['availability-location-name', 'admin-location-name', 'survey-location-name']) {
    message(id, location.name);
  }
  message('admin-mode', '接続中…');
  message('admin-status', '');
  message('survey-status', '');
  $('admin-login').hidden = true;
  $('admin-dashboard').hidden = true;
  $('container-list').replaceChildren();
  $('analytics').replaceChildren();
  for (const button of [$('demo-login'), loginForm.querySelector('button'), $('sign-out'), $('reset-demo')]) {
    button.disabled = false;
  }
  surveyButton.disabled = true;
  loginForm.reset();
  surveyForm.reset();
  syncIdeaField();
  addForm.reset();
  addForm.elements.type.value = spaceTypes[0];
  addForm.elements.slot.replaceChildren();
  syncRoomLabelField();
  renderPlacement();
  publicView();
}

function updateAuthentication(context, isAdmin) {
  if (activeSite !== context) return;
  stopSurveys(context);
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
  const subscription = {};
  context.surveySubscription = subscription;
  const isCurrent = () => activeSite === context && context.surveySubscription === subscription;
  subscription.stop = context.store.surveys(
    (data) => {
      if (!isCurrent()) return;
      surveys = data;
      analyticsState = 'ready';
      renderAnalytics();
    },
    () => {
      if (!isCurrent()) return;
      analyticsState = 'error';
      renderAnalytics();
    },
  );
}

async function connectSite(location) {
  const previous = activeSite;
  const context = { location, pending: new Set() };
  activeSite = context;
  stopSite(previous);
  resetSiteView(location);

  try {
    const store = await createStore(location.id);
    if (activeSite !== context) {
      store.dispose?.();
      return;
    }
    context.store = store;
    surveyButton.disabled = false;
    message('admin-mode', store.demo
      ? 'デモモード · データはこのブラウザーに保存されます。'
      : 'Firebase 接続モード');
    $('demo-login').hidden = !store.demo;
    loginForm.hidden = store.demo;
    $('reset-panel').hidden = !store.demo;
    context.stopContainers = store.containers(
      (data, fromCache = false) => {
        if (activeSite !== context) return;
        containers = data;
        cached = fromCache;
        availability = 'ready';
        refreshSite();
      },
      () => {
        if (activeSite !== context) return;
        containers = [];
        availability = 'error';
        refreshSite();
      },
    );
    context.stopAuth = store.auth(
      (isAdmin) => updateAuthentication(context, isAdmin),
      () => {
        if (activeSite === context) message('admin-status', 'ログイン状態を確認できませんでした。', true);
      },
    );
  } catch {
    if (activeSite !== context) return;
    stopSite(context);
    context.store = undefined;
    surveyButton.disabled = true;
    availability = 'error';
    authenticated = false;
    $('admin-login').hidden = true;
    $('admin-dashboard').hidden = true;
    publicView();
    message('survey-status', '接続またはブラウザーの保存設定を確認してください。', true);
    message('admin-status', '管理機能を初期化できませんでした。', true);
  }
}

subscribeLocation(connectSite);
