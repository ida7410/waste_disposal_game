// Profile screen (SPEC.md 14.4, 14.8): nickname, streak, privacy note, delete my data.
// Plain and functional for now (design comes later). Player text only via textContent.
import { band } from './band.js';
import { pointsCoinSvg, sparkleSvg } from './icons.js';
import { el, mount, announce } from './dom.js';
import { PRIVACY_NOTE } from './privacy.js';
import { nicknameLine, streakLine, pointKindText, dayLabel, REDEEM_TEXT } from './text.js';
import { torontoDay } from './streak.js';
import { trimNickname, nicknameFormatOk, NICKNAME_FORMAT_MESSAGE } from './nickname.js';

const COULD_NOT_REACH = 'Couldn’t reach the server. Check your connection and try again.';

/** online: js/online.js client. onDeleted: clear this device, after the server deleted the player. */
export function showProfile(root, { online, onHome, onDeleted }) {
  const status = el('p', { class: 'profile-status', role: 'status' });
  const name = el('span', { class: 'profile-name' });
  const streak = el('p', { class: 'streak-line', hidden: true });
  const pointsBalance = el('p', { class: 'points-balance', 'aria-label': 'Sortify points balance' });
  const pointsEmpty = el('p', { class: 'card-sub', hidden: true }, "No points yet. Finish Today’s sort to earn some.");
  const pointsList = el('ol', { class: 'points-history', 'aria-label': 'Recent points' });
  const input = el('input', {
    id: 'nickname', class: 'text-input', type: 'text', maxlength: '16', autocomplete: 'off',
    spellcheck: 'false', 'aria-describedby': 'nickname-hint',
  });
  const save = el('button', { class: 'btn btn-primary', type: 'submit' }, 'Save');
  const clear = el('button', { class: 'btn', type: 'button', onclick: () => saveNickname(null) }, 'Clear');
  const form = el('form', { class: 'profile-form', onsubmit: (e) => { e.preventDefault(); saveNickname(input.value); } },
    el('label', { for: 'nickname' }, 'Nickname (optional)'),
    input,
    // The no-nickname note: a plain muted line under the field (U3b review).
    el('p', { class: 'profile-note card-sub' }, name),
    el('p', { id: 'nickname-hint', class: 'card-sub' }, '3 to 16 letters, numbers, spaces, _ or -. Not your real name.'),
    el('div', { class: 'row-actions' }, save, clear));

  // Deleting is confirmed here on the screen (no browser pop-ups, AGENTS.md).
  const confirmBox = el('div', { class: 'confirm-box', hidden: true },
    el('p', {}, 'This deletes your player, your results and your streak from our server, and clears this device. It can’t be undone.'),
    el('div', { class: 'row-actions' },
      el('button', { class: 'btn btn-danger', type: 'button', onclick: deleteData }, 'Yes, delete my data'),
      el('button', { class: 'btn', type: 'button', onclick: () => toggleConfirm(false) }, 'Cancel')));
  const askDelete = el('button', { class: 'btn', type: 'button', onclick: () => toggleConfirm(true) }, 'Delete my data');

  mount(root, el('div', { class: 'screen menu profile' },
    band({ title: 'Your profile', back: { label: 'Back to home', onClick: onHome } }),
    // Order (U3b review): Sortify points, then the nickname, then your data.
    el('section', { class: 'profile-section', 'aria-labelledby': 'points-title' },
      el('h2', { id: 'points-title' }, 'Sortify points'),
      el('div', { class: 'points-box' }, el('span', { class: 'coin', html: pointsCoinSvg(44) }), pointsBalance),
      pointsEmpty,
      pointsList,
      el('div', { class: 'redeem-row' },
        el('p', {}, REDEEM_TEXT.title),
        el('p', { class: 'card-sub' }, REDEEM_TEXT.note))),
    // The streak on its own line, not inside the points card (U3 follow-up).
    el('p', { class: 'profile-streak' }, streak),
    el('section', { class: 'profile-section profile-nick' }, form, status),
    el('section', { class: 'profile-section' },
      el('h2', {}, 'Your data'),
      el('p', { class: 'card-sub' }, PRIVACY_NOTE),
      askDelete, confirmBox)));

  function setBusy(busy) {
    for (const b of [save, clear, askDelete, input]) b.disabled = busy;
  }

  function say(text) {
    status.textContent = text;
    announce(text);
  }

  function show(me) {
    name.textContent = nicknameLine(me.nickname);
    input.value = me.nickname ?? '';
    streak.textContent = streakLine(me.streak ?? {});
    streak.hidden = false;
    const points = me.points ?? { balance: 0, history: [] };
    pointsBalance.textContent = String(points.balance);
    pointsEmpty.hidden = points.history.length > 0;
    pointsList.replaceChildren(...points.history.map((e) => el('li', {},
      el('span', { class: 'points-kind' }, pointKindText(e.kind)),
      el('span', { class: 'points-day' }, dayLabel(e.day, torontoDay(new Date()))),
      el('span', { class: 'points-amount' }, el('span', { class: 'coin-mini', html: sparkleSvg(14) }), ` +${e.amount}`))));
  }

  function toggleConfirm(open) {
    confirmBox.hidden = !open;
    askDelete.hidden = open;
    (open ? confirmBox.querySelector('button') : askDelete).focus();
  }

  async function load() {
    setBusy(true);
    status.textContent = 'Loading…';
    // A player is normally made at boot; make one now if that failed.
    const p = await online.ensurePlayer();
    const res = p.ok ? await online.me() : p;
    if (!root.contains(status)) return; // Left the screen meanwhile.
    setBusy(false);
    if (res.ok) {
      status.textContent = '';
      show(res.data);
    } else {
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
