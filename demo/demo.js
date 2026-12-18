// The demo host page (SPEC 16.7): a pretend parking app that opens Sortify at its three entry points (16.2).
// Sortify runs in frames from this same site; the page listens only to its own origin and to messages with
// source 'sortify' (16.5). The entry-point rules are in rules.js.
import { afterParking, afterParkingNotNow, afterParkingPlay, hideDailyCard, dailyCardHidden, resetDemoRules } from './rules.js';

const $ = (id) => document.getElementById(id);
const store = window.localStorage;
const gameUrl = (entry) =>
  `../index.html?embed=1&entry=${encodeURIComponent(entry)}&hostOrigin=${encodeURIComponent(location.origin)}`;

// ---- Tabs ----
let tab = 'home';
function showTab(name) {
  tab = name;
  for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === name));
  for (const s of document.querySelectorAll('[data-screen]')) s.hidden = s.dataset.screen !== name;
  if (name === 'home') loadDailyCard();
  if (name === 'park') resetParking();
  if (name === 'charge') startCharging();
}
for (const b of document.querySelectorAll('[data-tab]')) b.addEventListener('click', () => showTab(b.dataset.tab));
for (const b of document.querySelectorAll('[data-go]')) b.addEventListener('click', () => showTab(b.dataset.go));

// ---- A: Item of the Day ----
const dailyFrame = $('daily-frame');
function loadDailyCard() {
  const hidden = dailyCardHidden(store);
  dailyFrame.closest('.daily').hidden = hidden;
  $('daily-hidden').hidden = !hidden;
  if (!hidden) dailyFrame.src = gameUrl('daily');
}
$('daily-hide').addEventListener('click', () => {
  hideDailyCard(store);
  dailyFrame.removeAttribute('src');
  loadDailyCard();
});

// ---- B: After you park ----
let parkTimer = null;
const note = (text) => { $('park-note').textContent = text; };
const WHY = {
  first: 'Demo: no Sortify card on the first parking session. Start another session to see it.',
  today: 'Demo: the Sortify card already showed today.',
  paused: 'Demo: the Sortify card is paused for 7 days after two Not Now in a row.',
};
function resetParking() {
  clearTimeout(parkTimer);
  $('park-start').hidden = false;
  $('park-status').hidden = true;
  $('park-end').hidden = true;
  $('after-park').hidden = true;
  note('');
}
$('park-start').addEventListener('click', () => {
  $('park-start').hidden = true;
  $('park-status').hidden = false;
  $('park-end').hidden = false;
  note('');
  parkTimer = setTimeout(() => {
    const out = afterParking(store);
    if (out.show) {
      $('after-park').hidden = false;
      $('pop-play').focus();
    } else note(WHY[out.why]);
  }, 1000);
});
$('park-end').addEventListener('click', resetParking);
$('pop-later').addEventListener('click', () => {
  $('after-park').hidden = true;
  if (afterParkingNotNow(store)) note(WHY.paused);
  $('park-end').focus();
});
$('pop-play').addEventListener('click', () => {
  afterParkingPlay(store);
  $('after-park').hidden = true;
  openSheet('home', $('park-end'));
});
$('park-reset').addEventListener('click', () => {
  resetDemoRules(store);
  note('Demo rules reset: the next parking session counts as the first.');
});

// ---- C: While charging ----
function startCharging() {
  // Each visit to the charging screen is a new charging session: the card shows in full again.
  $('charge-card').hidden = false;
  $('charge-link').hidden = true;
}
$('charge-dismiss').addEventListener('click', () => {
  $('charge-card').hidden = true;
  $('charge-link').hidden = false;
  $('charge-link').focus();
});
for (const b of document.querySelectorAll('[data-play]')) b.addEventListener('click', () => openSheet(b.dataset.play, b));

// ---- The sheet: the full game over the dimmed host ----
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
  if (tab === 'home') loadDailyCard(); // the game may have answered or moved on; show the card as it is now
  returnFocus?.focus?.();
}
$('sheet-backdrop').addEventListener('click', closeSheet);
// A tap on the handle closes; a drag decides by itself (below), so the click after a drag is ignored.
let dragged = false;
$('sheet-handle').addEventListener('click', () => { if (dragged) dragged = false; else closeSheet(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

// Drag the handle down to close; a short drag springs back.
let dragFrom = null;
const handle = $('sheet-handle');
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
  if (moved > 80) { e.preventDefault(); closeSheet(); } else sheet.style.transform = '';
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

showTab('home');
