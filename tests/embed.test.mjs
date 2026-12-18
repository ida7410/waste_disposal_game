// Embed mode (SPEC.md 16.5) and the Item of the Day card's bins (16.6). No DOM: windows are stand-ins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { embedOptions, hostOrigin, sendToHost, ENTRIES } from '../js/embed.js';
import { emit } from '../js/events.js';
import { dailyItems, dailyChoices, DAILY_CHOICES } from '../js/daily.js';
import { addDays } from '../js/streak.js';

const data = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));

/** A framed page: its parent records the messages it is sent. */
function framed({ search = '', referrer = '', Sortify } = {}) {
  const sent = [];
  const parent = { postMessage: (msg, origin) => sent.push({ msg, origin }) };
  const win = { location: { search }, document: { referrer }, parent, sent };
  if (Sortify) win.Sortify = Sortify;
  return win;
}

test('embed=1 turns embed mode on; the entry is home, continue, today or daily (default home)', () => {
  assert.deepEqual(embedOptions(''), { embed: false, entry: 'home' });
  assert.deepEqual(embedOptions('?embed=1'), { embed: true, entry: 'home' });
  for (const entry of ENTRIES) assert.equal(embedOptions(`?embed=1&entry=${entry}`).entry, entry);
  assert.equal(embedOptions('?embed=1&entry=shop').entry, 'home', 'an unknown entry opens Home');
  assert.equal(embedOptions('?entry=daily').entry, 'home', 'no entry outside embed mode');
  assert.deepEqual(embedOptions('?group=cafe&embed=1&entry=today'), { embed: true, entry: 'today' }, 'other parameters still work');
});

test('the host origin: window.Sortify.hostOrigin, then the hostOrigin parameter, then the referrer; never *', () => {
  assert.equal(hostOrigin(framed({ Sortify: { hostOrigin: 'https://host.test/app' }, search: '?hostOrigin=https://param.test', referrer: 'https://ref.test/x' })), 'https://host.test');
  assert.equal(hostOrigin(framed({ search: '?embed=1&hostOrigin=https://param.test', referrer: 'https://ref.test/x' })), 'https://param.test');
  assert.equal(hostOrigin(framed({ referrer: 'https://ref.test/page?a=1' })), 'https://ref.test');
  assert.equal(hostOrigin(framed({ search: '?hostOrigin=*' })), null);
  assert.equal(hostOrigin(framed({ search: '?hostOrigin=javascript:alert(1)' })), null);
  assert.equal(hostOrigin(framed()), null);
});

test('events go to the host hook first, else (embed, in a frame) to the parent at the host origin', () => {
  const calls = [];
  const hooked = framed({ referrer: 'https://ref.test/', Sortify: { onEvent: (e) => calls.push(e) } });
  assert.equal(sendToHost({ type: 'close' }, { win: hooked, embed: true }), 'hook');
  assert.deepEqual(calls, [{ type: 'close' }]);
  assert.equal(hooked.sent.length, 0, 'no message when the hook took it');

  const plain = framed({ referrer: 'https://ref.test/' });
  assert.equal(sendToHost({ type: 'ready', height: 180 }, { win: plain, embed: true }), 'message');
  assert.deepEqual(plain.sent, [{ msg: { source: 'sortify', type: 'ready', height: 180 }, origin: 'https://ref.test' }]);

  assert.equal(sendToHost({ type: 'close' }, { win: framed({ referrer: 'https://ref.test/' }), embed: false }), null, 'no message outside embed mode');
  assert.equal(sendToHost({ type: 'close' }, { win: framed(), embed: true }), null, 'no message without a known origin');
  const top = { location: { search: '?embed=1' }, document: { referrer: 'https://ref.test/' } };
  top.parent = top;
  assert.equal(sendToHost({ type: 'close' }, { win: top, embed: true }), null, 'no message when not in a frame');
});

test('emit uses the same order, and reads embed mode from the page address', () => {
  const win = framed({ search: '?embed=1&entry=daily', referrer: 'https://ref.test/' });
  assert.equal(emit('open-full', { entry: 'today' }, win), true);
  assert.deepEqual(win.sent[0], { msg: { source: 'sortify', type: 'open-full', entry: 'today' }, origin: 'https://ref.test' });
  assert.equal(emit('level_start', {}, framed({ referrer: 'https://ref.test/' })), false, 'not embedded: only the hook');
});

test('the card shows three bins: the right one and two others, the same all day', () => {
  for (let i = 0; i < 120; i++) {
    const day = addDays('2026-12-01', i);
    const item = dailyItems(data.items, day)[0];
    const three = dailyChoices(data.bins, item, day);
    assert.equal(three.length, DAILY_CHOICES);
    assert.equal(new Set(three.map((b) => b.id)).size, 3, 'three different bins');
    assert.ok(three.some((b) => b.id === item.bin), 'the right bin is one of them');
    assert.deepEqual(dailyChoices(data.bins, item, day), three, 'the same on a reload');
  }
});

test('every item of the day gets its own three bins, and the right one moves between items', () => {
  let moved = 0;
  for (let i = 0; i < 60; i++) {
    const day = addDays('2026-12-01', i);
    const places = dailyItems(data.items, day).map((item) => {
      const three = dailyChoices(data.bins, item, day);
      assert.equal(new Set(three.map((b) => b.id)).size, 3);
      assert.ok(three.some((b) => b.id === item.bin));
      return three.findIndex((b) => b.id === item.bin);
    });
    if (new Set(places).size > 1) moved += 1;
  }
  assert.ok(moved >= 55, `the right bin moved within the day on ${moved} of 60 days`);
});

test('the right bin is not always in the same place', () => {
  const places = new Set();
  for (let i = 0; i < 60; i++) {
    const day = addDays('2026-12-01', i);
    const item = dailyItems(data.items, day)[0];
    places.add(dailyChoices(data.bins, item, day).findIndex((b) => b.id === item.bin));
  }
  assert.equal(places.size, 3);
});
