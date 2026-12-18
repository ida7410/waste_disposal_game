// The demo host page (SPEC 16.7): a pretend parking app and a pretend bike share app that open Sortify at its entry
// points (16.2). Sortify runs in frames from this same site; the page listens only to its own origin and to messages
// with source 'sortify' (16.5). The entry-point rules are in rules.js, the bike map in map.js.
import { afterSession, sessionNotNow, sessionPlay, hideDailyCard, dailyCardHidden, resetDemoRules } from './rules.js';
import { mapSvg } from './map.js';

const $ = (id) => document.getElementById(id);
const store = window.localStorage;
const gameUrl = (entry) =>
  `../index.html?embed=1&entry=${encodeURIComponent(entry)}&hostOrigin=${encodeURIComponent(location.origin)}`;

// What the demo says when entry point B is skipped (16.2 rules).
const WHY = {
  first: (what) => `Demo: no Sortify card after the first ${what}. Try another to see it.`,
  today: () => 'Demo: the Sortify card already showed today.',
  paused: () => 'Demo: the Sortify card is paused for 7 days after two Not Now in a row.',
};
const SESSIONS = {
  park: { title: "You're parked. Got a minute?", what: 'parking session', note: 'park-note', entry: 'home' },
  ride: { title: 'Ride done. Got a minute?', what: 'ride', note: 'ride-note', entry: 'home' },
};

// ---- The two apps ----
let app = 'park';
function showApp(name) {
  app = name;
  for (const b of document.querySelectorAll('[data-app]')) b.setAttribute('aria-selected', String(b.dataset.app === name));
  $('app-park').hidden = name !== 'park';
  $('app-bike').hidden = name !== 'bike';
  document.querySelector('.phone').classList.toggle('bike-mode', name === 'bike');
  closeAfter();
  if (name === 'park') showPark('home');
  else stopRide();
}
for (const b of document.querySelectorAll('[data-app]')) b.addEventListener('click', () => showApp(b.dataset.app));

// ---- Parking app: home, session, charging ----
let parkScreen = 'home';
let timer = null;
function showPark(name) {
  parkScreen = name;
  clearTimeout(timer);
  for (const s of document.querySelectorAll('[data-park]')) s.hidden = s.dataset.park !== name;
  $('park-note').textContent = '';
  $('park-home-note').textContent = '';
  if (name === 'home') loadDailyCard();
  if (name === 'charge') { $('charge-card').hidden = false; $('charge-link').hidden = true; } // a new charging session
  document.querySelector(`[data-park="${name}"]`).scrollTop = 0;
}
for (const b of document.querySelectorAll('[data-park-back]')) b.addEventListener('click', () => showPark('home'));
$('park-new').addEventListener('click', () => {
  showPark('session');
  timer = setTimeout(() => sessionDone('park'), 1000);
});
$('park-ev').addEventListener('click', () => showPark('charge'));
$('park-gated').addEventListener('click', () => { $('park-home-note').textContent = 'Demo: gated parking is not part of this demo.'; });
$('demo-reset').addEventListener('click', () => {
  resetDemoRules(store);
  $('park-note').textContent = 'Demo rules reset: the next parking session and ride count as the first.';
});

// Entry point A: the Item of the Day card in the parking app's bottom sheet.
const dailyFrame = $('daily-frame');
function loadDailyCard() {
  const hidden = dailyCardHidden(store);
  $('daily').hidden = hidden;
  $('daily-hidden').hidden = !hidden;
  if (!hidden) dailyFrame.src = gameUrl('daily');
  else dailyFrame.removeAttribute('src');
}
$('daily-hide').addEventListener('click', () => { hideDailyCard(store); loadDailyCard(); });

// Entry point C: while charging. ✕ collapses the card to a one-line link for this charging session.
$('charge-dismiss').addEventListener('click', () => {
  $('charge-card').hidden = true;
  $('charge-link').hidden = false;
  $('charge-link').focus();
});

// ---- Bike app: a drawn map, Scan starts a pretend ride, End Ride ends it ----
$('map').innerHTML = mapSvg();
let rideTimer = null;
function stopRide() {
  clearInterval(rideTimer);
  $('ride-idle').hidden = false;
  $('ride-on').hidden = true;
}
$('ride-start').addEventListener('click', () => {
  $('ride-note').textContent = '';
  $('ride-idle').hidden = true;
  $('ride-on').hidden = false;
  let seconds = 12;
  const clock = $('ride-on').querySelector('.bike-h');
  clock.textContent = '0:12';
  rideTimer = setInterval(() => { seconds += 1; clock.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`; }, 1000);
  $('ride-end').focus();
});
$('ride-end').addEventListener('click', () => {
  stopRide();
  sessionDone('ride');
});

// ---- Entry point B: after a parking session starts, or after a ride ends ----
let afterKind = null;
function sessionDone(kind) {
  const out = afterSession(store, kind);
  const s = SESSIONS[kind];
  if (!out.show) { $(s.note).textContent = WHY[out.why](s.what); return; }
  afterKind = kind;
  $('pop-title').textContent = s.title;
  $('after').hidden = false;
  $('pop-play').focus();
}
function closeAfter() { $('after').hidden = true; afterKind = null; }
$('pop-later').addEventListener('click', () => {
  const kind = afterKind;
  closeAfter();
  if (kind && sessionNotNow(store, kind)) $(SESSIONS[kind].note).textContent = WHY.paused();
});
$('pop-play').addEventListener('click', () => {
  const kind = afterKind;
  closeAfter();
  sessionPlay(store, kind);
  openSheet(SESSIONS[kind].entry, kind === 'park' ? document.querySelector('[data-park="session"] [data-park-back]') : $('ride-start'));
});

for (const b of document.querySelectorAll('[data-play]')) b.addEventListener('click', () => openSheet(b.dataset.play, b));

// ---- The sheet: the full game over the dimmed app ----
const sheet = $('sheet');
const sheetFrame = $('sheet-frame');
let returnFocus = null;
function openSheet(entry, from = document.activeElement) {
  returnFocus = from;
  sheetFrame.src = gameUrl(entry);
  $('sheet-backdrop').hidden = false;
  sheet.hidden = false;
  sheet.style.transform = '';
  sheetFrame.focus();
}
function closeSheet() {
  if (sheet.hidden) return;
  sheet.hidden = true;
  $('sheet-backdrop').hidden = true;
  sheetFrame.removeAttribute('src');
  if (app === 'park' && parkScreen === 'home') loadDailyCard(); // the game may have answered or moved on
  returnFocus?.focus?.();
}
$('sheet-backdrop').addEventListener('click', closeSheet);
// A tap on the handle closes; a drag decides by itself (below), so the click after a drag is ignored.
let dragged = false;
const handle = $('sheet-handle');
handle.addEventListener('click', () => { if (dragged) dragged = false; else closeSheet(); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!sheet.hidden) closeSheet();
  else if (!$('after').hidden) $('pop-later').click();
});

// Drag the handle down to close; a short drag springs back.
let dragFrom = null;
handle.addEventListener('pointerdown', (e) => { dragFrom = e.clientY; handle.setPointerCapture(e.pointerId); });
handle.addEventListener('pointermove', (e) => {
  if (dragFrom == null) return;
  sheet.style.transform = `translateY(${Math.max(0, e.clientY - dragFrom)}px)`;
});
handle.addEventListener('pointerup', (e) => {
  if (dragFrom == null) return;
  const moved = e.clientY - dragFrom;
  dragFrom = null;
  dragged = Math.abs(moved) > 5;
  if (moved > 80) closeSheet(); else sheet.style.transform = '';
});
handle.addEventListener('pointercancel', () => { dragFrom = null; sheet.style.transform = ''; });

// ---- Messages from Sortify ----
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.data?.source !== 'sortify') return;
  const { type } = e.data;
  if (e.source === dailyFrame.contentWindow) {
    if ((type === 'ready' || type === 'resize') && e.data.height > 0) dailyFrame.style.height = `${e.data.height}px`;
    if (type === 'open-full') openSheet(e.data.entry ?? 'home', dailyFrame);
  } else if (e.source === sheetFrame.contentWindow) {
    if (type === 'close') closeSheet();
    if (type === 'open-full') sheetFrame.src = gameUrl(e.data.entry ?? 'home');
  }
});

showApp('park');
