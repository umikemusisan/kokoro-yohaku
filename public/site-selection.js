import { locations } from './location-data.js';

const listeners = new Set();
const findLocation = (id) => locations.find((location) => location.id === id);
const locationFromUrl = () =>
  findLocation(new URL(window.location.href).searchParams.get('location')) ?? locations[0];

let current = locationFromUrl();

function updateLocation(next) {
  if (next === current) return;
  current = next;
  listeners.forEach((callback) => callback(next));
}

export function setLocation(id) {
  const next = findLocation(id);
  if (!next || next === current) return;
  const url = new URL(window.location.href);
  url.searchParams.set('location', id);
  window.history.replaceState(window.history.state, '', url);
  updateLocation(next);
}

export function subscribeLocation(callback) {
  listeners.add(callback);
  callback(current);
  return () => listeners.delete(callback);
}

window.addEventListener('popstate', () => updateLocation(locationFromUrl()));
