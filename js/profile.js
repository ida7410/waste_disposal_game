// Profile screen (SPEC.md 14.4, 14.8, 16.4): the points tile, a locked redeem row, recent points,
// the streak, the nickname row, "What we save" (closed by default) and "Delete my data".
// Player text only via textContent.
import { band } from './band.js';
import { pointsCoinSvg, sparkleSvg, flameSvg } from './icons.js';
import { el, mount, announce } from './dom.js';
import { PRIVACY_NOTE } from './privacy.js';
import { streakLine, pointKindText, dayLabel, REDEEM_TEXT } from './text.js';
import { torontoDay } from './streak.js';
import { trimNickname, nicknameFormatOk, NICKNAME_FORMAT_MESSAGE } from './nickname.js';

const COULD_NOT_REACH = 'Couldn’t reach the server. Check your connection and try again.';
const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
function skelBar(cls) {
  return el('span', { class: `skel-bar ${cls}`, 'aria-hidden': 'true' });
}
const NO_NICKNAME_NOTE = 'No nickname yet. Players without one won’t be shown on leaderboards.';

/** online: js/online.js client. onDeleted: clear this device, after the server deleted the player. */
export function showProfile(root, { online, onHome, onDeleted, focus = null }) {
  const status = el('p', { class: 'profile-status', role: 'status' });
  // The balance reads "–" until it loads, so the tile never looks empty.
  const balance = el('p', { class: 'pts-big', 'aria-label': 'Sortify points balance' }, '–');
  const pointsEmpty = el('p', { class: 'card-sub pts-empty', hidden: true }, 'No points yet. Finish Today’s sort to earn some.');
  const histList = el('ol', { class: 'points-history', 'aria-label': 'Recent points' });
  const hist = el('section', { class: 'tile hist', hidden: true }, el('h2', {}, 'Recent points'), histList);
  const streakText = el('span', {});
  const streak = el('p', { class: 'tile daily-line line-icon-row profile-streak', hidden: true },
    el('span', { class: 'line-icon', html: flameSvg(24) }), streakText);

  // Nickname: a row with the name (or "None yet") and a Change / Add button; the editor opens inline.
  const nickValue = el('p', { class: 'nick-value' }, 'None yet');
  const changeBtn = el('button', { class: 'btn btn-small', type: 'button', onclick: () => openEditor(true) }, 'Add');
  const input = el('input', {
    id: 'nickname', class: 'text-input', type: 'text', maxlength: '16', autocomplete: 'off',
    spellcheck: 'false', 'aria-describedby': 'nickname-hint',
  });
  const noteEl = el('p', { class: 'profile-note card-sub' }, NO_NICKNAME_NOTE);
  const save = el('button', { class: 'btn btn-primary', type: 'submit' }, 'Save');
  const cancel = el('button', { class: 'btn', type: 'button', onclick: () => openEditor(false) }, 'Cancel');
  const editor = el('form', { class: 'profile-form', hidden: true, onsubmit: (e) => { e.preventDefault(); saveNickname(input.value); } },
    el('label', { for: 'nickname' }, 'Nickname (optional)'),
    input,
    noteEl,
    el('p', { id: 'nickname-hint', class: 'card-sub' }, '3 to 16 letters, numbers, spaces, _ or -. Not your real name.'),
    el('div', { class: 'row-actions' }, save, cancel));
  const nickTile = el('section', { class: 'tile nick-tile', 'aria-label': 'Nickname' },
    el('div', { class: 'nick-row' },
      el('div', { class: 'nick-main' }, el('p', { class: 'nick-label' }, 'Nickname'), nickValue),
      changeBtn),
    editor);

  // What we save: a toggle, closed by default.
  const saveBtn = el('button', { class: 'data-toggle', type: 'button', 'aria-expanded': 'false' }, 'What we save');
  const savePanel = el('p', { class: 'card-sub', hidden: true }, PRIVACY_NOTE);
  saveBtn.addEventListener('click', () => {
    const open = saveBtn.getAttribute('aria-expanded') !== 'true';
    saveBtn.setAttribute('aria-expanded', String(open));
    savePanel.hidden = !open;
  });

  // Deleting is confirmed here on the screen (no browser pop-ups, AGENTS.md).
  const confirmBox = el('div', { class: 'confirm-box', hidden: true },
    el('p', {}, 'This deletes your player, your results and your streak from our server, and clears this device. It can’t be undone.'),
    el('div', { class: 'row-actions' },
      el('button', { class: 'btn btn-danger', type: 'button', onclick: deleteData }, 'Yes, delete my data'),
      el('button', { class: 'btn', type: 'button', onclick: () => toggleConfirm(false) }, 'Cancel')));
  const askDelete = el('button', { class: 'btn btn-danger-outline', type: 'button', onclick: () => toggleConfirm(true) }, 'Delete my data');

  // From the points pill (round 5): the points card is brought into view and focused once the screen is drawn.
  if (focus === 'points') requestAnimationFrame(() => focusPointsCard(root));
  mount(root, el('div', { class: 'screen menu profile' },
    band({ title: 'Your Profile', back: { label: 'Back to Home', onClick: onHome } }),
    el('section', { class: 'tile ptsbox', 'aria-labelledby': 'points-title' },
      el('span', { class: 'coin', html: pointsCoinSvg(56) }),
      el('div', {},
        balance,
        el('p', { class: 'pts-label', id: 'points-title' }, 'Sortify points'),
        pointsEmpty)),
    el('div', { class: 'soon-row' },
      el('span', { class: 'soon-icon', html: LOCK }),
      el('div', {},
        el('p', { class: 'soon-title' }, REDEEM_TEXT.title),
        el('p', { class: 'soon-note' }, REDEEM_TEXT.note))),
    hist,
    streak,
    nickTile,
    status,
    el('section', { class: 'profile-section data-section' },
      saveBtn,
      savePanel,
      askDelete,
      confirmBox)));

  function setBusy(busy) {
    for (const b of [save, cancel, changeBtn, askDelete, input]) b.disabled = busy;
  }

  function say(text) {
    status.textContent = text;
    announce(text);
  }

  // The editor opens with the current name and the note; Cancel closes it and restores the field.
  function openEditor(open) {
    editor.hidden = !open;
    changeBtn.hidden = open;
    if (open) input.focus();
    else input.value = input.dataset.current ?? '';
  }

  function show(me) {
    input.dataset.current = me.nickname ?? '';
    input.value = me.nickname ?? '';
    nickValue.textContent = me.nickname ?? 'None yet';
    changeBtn.textContent = me.nickname ? 'Change' : 'Add';
    noteEl.hidden = Boolean(me.nickname);
    streakText.textContent = streakLine(me.streak ?? {});
    streak.hidden = false;
    const points = me.points ?? { balance: 0, history: [] };
    balance.textContent = String(points.balance);
    pointsEmpty.hidden = points.history.length > 0;
    hist.hidden = points.history.length === 0;
    histList.replaceChildren(...points.history.map((e) => el('li', { class: 'hist-row' },
      el('span', { class: 'points-kind' }, pointKindText(e.kind)),
      el('span', { class: 'points-day' }, dayLabel(e.day, torontoDay(new Date()))),
      el('span', { class: 'points-amount' }, el('span', { class: 'coin-mini', html: sparkleSvg(16) }), ` +${e.amount}`))));
  }

  function toggleConfirm(open) {
    confirmBox.hidden = !open;
    askDelete.hidden = open;
    (open ? confirmBox.querySelector('button') : askDelete).focus();
  }

  async function load() {
    setBusy(true);
    // Loading: layout-matched skeleton bars where the balance and the nickname will be (no "Loading…" text).
    balance.replaceChildren(skelBar('skel-balance'));
    nickValue.replaceChildren(skelBar('skel-name'));
    // A player is normally made at boot; make one now if that failed.
    const p = await online.ensurePlayer();
    const res = p.ok ? await online.me() : p;
    if (!root.contains(status)) return; // Left the screen meanwhile.
    setBusy(false);
    if (res.ok) {
      show(res.data);
    } else {
      balance.textContent = '–';
      nickValue.textContent = 'Not loaded yet';
      status.textContent = COULD_NOT_REACH;
    }
  }

  async function saveNickname(raw) {
    const value = trimNickname(raw);
    // Check the format here first; the server checks it again, plus blocked words.
    if (value !== null && !nicknameFormatOk(value)) {
      say(NICKNAME_FORMAT_MESSAGE);
      input.focus();
      return;
    }
    setBusy(true);
    say('Saving…');
    const res = await online.setNickname(value);
    setBusy(false);
    if (res.ok) {
      show(res.data);
      openEditor(false);
      say(res.data.nickname ? 'Nickname saved.' : 'Nickname cleared.');
    } else if (res.data?.error?.code === 'invalid_nickname') {
      say(res.data.error.message);
      input.focus();
    } else {
      say(COULD_NOT_REACH);
    }
  }

  async function deleteData() {
    for (const b of confirmBox.querySelectorAll('button')) b.disabled = true;
    say('Deleting…');
    const res = await online.deleteMe();
    if (!res.ok) {
      for (const b of confirmBox.querySelectorAll('button')) b.disabled = false;
      say(COULD_NOT_REACH);
      return;
    }
    onDeleted();
    mount(root, el('div', { class: 'screen menu' },
      el('header', { class: 'hero' },
        el('h1', { class: 'hero-title', tabindex: '-1', 'data-autofocus': true }, 'Your data is deleted'),
        el('p', { class: 'hero-sub' }, 'Your player, results and streak are gone from our server and this device.')),
      el('div', { class: 'actions' }, el('button', { class: 'btn btn-primary', type: 'button', onclick: onHome }, 'Home'))));
  }

  void load();
}

function focusPointsCard(root) {
  const box = root.querySelector('.ptsbox');
  if (!box) return;
  box.tabIndex = -1;
  box.scrollIntoView?.({ block: 'start' });
  box.focus({ preventScroll: true });
}
