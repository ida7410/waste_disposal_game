// Pop-ups for going online (SPEC.md 14.8): the privacy note, then an optional nickname.
// Native <dialog> shown as a modal: focus stays inside it and Esc means "not now" / "skip".
import { el, announce } from './dom.js';
import { PRIVACY_NOTE } from './privacy.js';
import { trimNickname, nicknameFormatOk, NICKNAME_FORMAT_MESSAGE } from './nickname.js';

function openDialog(labelId, onEscape, ...content) {
  const dialog = el('dialog', { class: 'dialog', 'aria-labelledby': labelId }, ...content);
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    onEscape();
  });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

/** The privacy note. Nothing is sent until OK; "Not now" plays offline. */
export function showPrivacyDialog({ onOk, onNotNow }) {
  const done = (fn) => () => {
    dialog.close();
    fn();
  };
  const dialog = openDialog('privacy-title', done(onNotNow),
    el('h2', { id: 'privacy-title' }, 'Save your results online?'),
    el('p', {}, PRIVACY_NOTE),
    el('p', { class: 'card-sub' }, 'Nothing is sent until you tap OK. You can play either way.'),
    el('div', { class: 'row-actions' },
      el('button', { class: 'btn btn-primary', type: 'button', autofocus: true, onclick: done(onOk) }, 'OK'),
      el('button', { class: 'btn btn-ghost', type: 'button', onclick: done(onNotNow) }, 'Not now')));
}

/**
 * Pick a nickname right after OK. Continue stays disabled while the box is empty.
 * save(nickname) resolves to the online.js result ({ ok, data }).
 */
export function showNicknameDialog({ save }) {
  const status = el('p', { class: 'profile-status', role: 'status' });
  const input = el('input', {
    id: 'first-nickname', class: 'text-input', type: 'text', maxlength: '16', autocomplete: 'off',
    spellcheck: 'false', autofocus: true, 'aria-describedby': 'first-nickname-hint',
    oninput: () => { go.disabled = trimNickname(input.value) === null; },
  });
  const go = el('button', { class: 'btn btn-primary', type: 'submit', disabled: true }, 'Continue');
  const skip = el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => dialog.close() }, 'Skip');
  const form = el('form', { class: 'profile-form', onsubmit: (e) => { e.preventDefault(); submit(); } },
    el('label', { for: 'first-nickname' }, 'Nickname'),
    input,
    el('p', { id: 'first-nickname-hint', class: 'card-sub' },
      '3 to 16 letters, numbers, spaces, _ or -. Not your real name. You can change it later in Your profile.'),
    status,
    el('div', { class: 'row-actions' }, go, skip));
  const dialog = openDialog('nickname-title', () => dialog.close(),
    el('h2', { id: 'nickname-title' }, 'Pick a nickname'),
    el('p', {}, 'It’s shown on leaderboards instead of your name. Optional.'),
    form);

  const say = (text) => {
    status.textContent = text;
  };

  async function submit() {
    const name = trimNickname(input.value);
    if (name === null) return;
    if (!nicknameFormatOk(name)) {
      say(NICKNAME_FORMAT_MESSAGE);
      input.focus();
      return;
    }
    go.disabled = true;
    skip.disabled = true;
    say('Saving…');
    const res = await save(name);
    skip.disabled = false;
    go.disabled = false;
    if (res.ok) {
      dialog.close();
      announce('Nickname saved.');
    } else if (res.data?.error?.code === 'invalid_nickname') {
      say(res.data.error.message);
      input.focus();
    } else {
      say('Couldn’t reach the server. Skip for now and set it later in Your profile.');
    }
  }
}
