import { locations } from './location-data.js';
import { setLocation, subscribeLocation } from './site-selection.js';

const list = document.getElementById('location-list');
const layout = list.closest('.locations-layout');
const source = document.getElementById('location-source');
const message = document.getElementById('location-selection');
const selectors = ['availability-location', 'admin-location'].map((id) =>
  document.getElementById(id),
);
for (const selector of selectors) {
  for (const place of locations) {
    selector.append(new Option(place.name, place.id));
  }
  selector.addEventListener('change', () => setLocation(selector.value));
}

const fields = {
  name: document.getElementById('location-name'),
  headline: document.getElementById('location-headline'),
  area: document.getElementById('location-area'),
  access: document.getElementById('location-access'),
  description: document.getElementById('location-description'),
};

const options = locations.map((place) => {
  const item = document.createElement('li');
  const button = document.createElement('button');
  const area = document.createElement('span');
  const name = document.createElement('span');

  button.type = 'button';
  button.className = 'location-choice';
  button.setAttribute('aria-controls', 'location-detail');
  area.className = 'location-choice-area';
  area.textContent = place.area;
  name.className = 'location-choice-name';
  name.textContent = place.name;
  button.append(area, name);
  item.append(button);
  list.append(item);
  button.addEventListener('click', () => setLocation(place.id));
  return { id: place.id, button };
});

function renderPlace(place, announce) {
  for (const selector of selectors) {
    selector.value = place.id;
  }
  for (const option of options) {
    option.button.setAttribute('aria-pressed', String(option.id === place.id));
  }
  for (const [key, element] of Object.entries(fields)) {
    element.textContent = place[key];
  }
  source.href = place.sourceUrl;
  source.setAttribute('aria-label', `${place.name}の公式アクセスを見る`);
  if (announce) message.textContent = `${place.name}の詳細を表示しました。`;
}

let announcedFirstSelection = false;
subscribeLocation((place) => {
  renderPlace(place, announcedFirstSelection);
  announcedFirstSelection = true;
});
layout.hidden = false;
