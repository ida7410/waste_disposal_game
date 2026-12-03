// "Use a test account" (SPEC.md 14.4, way 2). Plain and functional for now:
// design comes later (AGENTS.md). Text from the server (labels) is only ever
// set with textContent, through dom.js's text children.
import { el, mount, announce } from './dom.js';

/** "Tester A" for test accounts, else "Player" + last 4 hex digits of the ID (SPEC.md 14.4). */
export function playerName(me) {
  if (me?.label) return me.label;
  const hex = String(me?.playerId ?? '').replace(/[^0-9a-f]/gi, '');
  return `Player ${hex.slice(-4)}`;
}

const MESSAGES = {
  invalid: 'That code didn’t work. Check it and try again.',
  offline: 'Can’t reach the server. Check your connection and try again.',
  timeout: 'The server took too long to answer. Try again.',
  http: 'Something went wrong on the server. Try again later.',
  disabled: 'Online features are switched off in this version.',
};

export function renderAccount(root, { online, onBack }) {
  const status = el('p', { class: 'account-status', role: 'status' });
  const signedIn = el('section', { class: 'account-box', hidden: true });
  const input = el('input', {
    id: 'access-code', class: 'account-input', type: 'password', name: 'access-code',
    autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', inputmode: 'text',
  });
  const signInBtn = el('button', { class: 'btn btn-primary', type: 'submit' }, 'Sign in');
  const form = el('form', { class: 'account-box', onsubmit: (e) => { e.preventDefault(); signIn(); } },
    el('label', { for: 'access-code', class: 'account-label' }, 'Access code'),
    input,
    signInBtn);

  mount(root, el('div', { class: 'screen menu account' },
    el('header', { class: 'topbar' },
      el('button', { class: 'btn btn-ghost', type: 'button', onclick: onBack }, '‹ Home'),
      el('h1', { class: 'topbar-title', tabindex: '-1', 'data-autofocus': true }, 'Test account')),
    el('p', { class: 'hero-sub' }, 'For testers only. Paste the access code you were given. Keep it private: anyone with it can play as you.'),
    status, signedIn, form));

  function setStatus(text) {
    status.textContent = text;
    if (text) announce(text);
  }

  function showSignedIn(me) {
    form.hidden = true;
    signedIn.hidden = false;
    signedIn.replaceChildren(
      el('p', { class: 'account-name' }, `Signed in as ${playerName(me)}`),
      el('p', {}, `Daily streak on the server: ${me.streak?.current ?? 0} (best ${me.streak?.best ?? 0})`),
      el('button', { class: 'btn', type: 'button', onclick: signOut }, 'Sign out'));
    setStatus('');
  }

  function showForm(message = '') {
    signedIn.hidden = true;
    form.hidden = false;
    signInBtn.disabled = false;
    setStatus(message);
  }

  async function signIn() {
    signInBtn.disabled = true;
    setStatus('Checking…');
    const res = await online.signInWithCode(input.value);
    input.value = '';
    if (res.ok) showSignedIn(res.me);
    else showForm(MESSAGES[res.reason] ?? MESSAGES.http);
  }

  function signOut() {
    online.signOut();
    showForm('Signed out.');
    input.focus();
  }

  // Already signed in on this device? Check the stored token still works.
  if (online.loadPlayer()) {
    form.hidden = true;
    setStatus('Checking…');
    online.me().then((res) => {
      if (res.ok) return showSignedIn(res.data);
      if (res.reason === 'http' && res.status === 401) {
        online.signOut();
        return showForm('That access code no longer works. Ask for a new one.');
      }
      return showForm(MESSAGES[res.reason] ?? MESSAGES.http);
    });
  }
}
