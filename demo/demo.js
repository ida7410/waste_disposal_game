// The demo mockup page (SPEC 16.7): a pretend parking app and a pretend bike share app side by side, each opening
// Sortify at its entry points (16.2). Each phone has its own Sortify sheet and its own "Got a minute?" card. Every
// Play Sortify opens the small card (entry=daily) in the sheet; only Play More on it opens the full game there. Sortify
// runs in frames from this same site; the page listens only to its own origin and to messages with source 'sortify'
// (16.5). The entry-point rules are in rules.js, the bike map in map.js.
import { afterSession, sessionNotNow, sessionPlay, hideDailyCard, dailyCardHidden, resetDemoRules } from './rules.js';
import { mapSvg } from './map.js';

const $ = (id) => document.getElementById(id);
const store = window.localStorage;
const gameUrl = (entry) =>
  `../index.html?embed=1&entry=${encodeURIComponent(entry)}&hostOrigin=${encodeURIComponent(location.origin)}`;

// What the phone says when the "Got a minute?" card is skipped (16.2 rules).
const WHY = {
  first: (what) => `Demo: no Sortify card after the first ${what}. Try another to see it.`,
  today: () => 'Demo: the Sortify card already showed today.',
  paused: () => 'Demo: the Sortify card is paused for 7 days after two Not Now in a row.',
};
const SESSIONS = {
  park: { title: "You're parked. Got a minute?", what: 'parking session', note: 'park-note' },
  ride: { title: 'Ride done. Got a minute?', what: 'ride', note: 'ride-note' },
};

/** One fake phone: its game sheet (the full game over the dimmed app) and its "Got a minute?" card (B). */
function phone(el, { onClosed = () => {} } = {}) {
  const kind = el.dataset.kind;
  const q = (sel) => el.querySelector(sel);
  const sheet = q('[data-sheet]');
  const frame = q('[data-sheet-frame]');
  const backdrop = q('[data-backdrop]');
  const after = q('[data-after]');
  const handle = q('[data-handle]');
  let returnFocus = null;
  let afterFocus = null;

  const api = {
    el,
    frame,
    open(entry, from = document.activeElement) {
      for (const other of phones) if (other !== api) other.close(); // one game at a time (one saved run, 17.1)
      returnFocus = from;
      api.load(entry);
      backdrop.hidden = false;
      sheet.hidden = false;
      sheet.style.transform = '';
      frame.focus();
    },
    /** The small card fits its sheet to the card's height; any other entry is the full game, 88% of the phone. */
    load(entry) {
      sheet.classList.toggle('is-card', entry === 'daily');
      frame.style.height = '';
      frame.src = gameUrl(entry);
    },
    fit(height) {
      if (sheet.classList.contains('is-card') && height > 0) frame.style.height = `${height}px`;
    },
    close() {
      if (sheet.hidden) return;
      sheet.hidden = true;
      backdrop.hidden = true;
      frame.removeAttribute('src');
      onClosed();
      returnFocus?.focus?.();
    },
    get sheetOpen() { return !sheet.hidden; },
    /** A session ended (or started, for parking): shows B if the 16.2 rules allow, else says why. */
    sessionDone(focusAfter) {
      const out = afterSession(store, kind);
      const s = SESSIONS[kind];
      if (!out.show) { $(s.note).textContent = WHY[out.why](s.what); return; }
      afterFocus = focusAfter;
      q('[data-pop-title]').textContent = s.title;
      after.hidden = false;
      q('[data-pop-play]').focus();
    },
    closeAfter() { after.hidden = true; },
    get afterOpen() { return !after.hidden; },
  };

  q('[data-pop-later]').addEventListener('click', () => {
    api.closeAfter();
    if (sessionNotNow(store, kind)) $(SESSIONS[kind].note).textContent = WHY.paused();
    afterFocus?.focus?.();
  });
  q('[data-pop-play]').addEventListener('click', () => {
    api.closeAfter();
    sessionPlay(store, kind);
    api.open('daily', afterFocus);
  });
  for (const b of el.querySelectorAll('[data-play]')) b.addEventListener('click', () => api.open(b.dataset.play, b));

  backdrop.addEventListener('click', () => api.close());
  // A tap on the handle closes; a drag decides by itself, so the click after a drag is ignored.
  let dragged = false;
  let dragFrom = null;
  handle.addEventListener('click', () => { if (dragged) dragged = false; else api.close(); });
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
    if (moved > 80) api.close(); else sheet.style.transform = '';
  });
  handle.addEventListener('pointercancel', () => { dragFrom = null; sheet.style.transform = ''; });
  return api;
}

// ---- Parking app: home, session, charging ----
let parkScreen = 'home';
let timer = null;
// Whichever sheet closes, the home card shows where Today's Sort is now (it may have moved on in the sheet).
const refreshHome = () => { if (parkScreen === 'home') loadDailyCard(); };
const park = phone($('phone-park'), { onClosed: refreshHome });
const bike = phone($('phone-bike'), { onClosed: refreshHome });
const phones = [park, bike];

function showPark(name) {
  parkScreen = name;
  clearTimeout(timer);
  park.closeAfter();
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
  const back = document.querySelector('[data-park="session"] [data-park-back]');
  timer = setTimeout(() => park.sessionDone(back), 1000);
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
  bike.sessionDone($('ride-start'));
});

// Escape closes whatever is open on top: a game sheet, else a "Got a minute?" card.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const open = phones.find((p) => p.sheetOpen);
  if (open) { open.close(); return; }
  const asking = phones.find((p) => p.afterOpen);
  asking?.el.querySelector('[data-pop-later]').click();
});

// ---- Messages from Sortify ----
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.data?.source !== 'sortify') return;
  const { type } = e.data;
  // Any Sortify frame says the player's points total when it knows it (6a: the Sortify points row).
  if (type === 'points' && Number.isFinite(e.data.balance)) $('park-points-value').textContent = String(e.data.balance);
  if (e.source === dailyFrame.contentWindow) {
    if ((type === 'ready' || type === 'resize') && e.data.height > 0) dailyFrame.style.height = `${e.data.height}px`;
    if (type === 'open-full') park.open(e.data.entry ?? 'home', dailyFrame);
    return;
  }
  const from = phones.find((p) => e.source === p.frame.contentWindow);
  if (!from) return;
  if (type === 'close') from.close();
  if (type === 'ready' || type === 'resize') from.fit(e.data.height);
  if (type === 'open-full') from.load(e.data.entry ?? 'home');
});

showPark('home');
