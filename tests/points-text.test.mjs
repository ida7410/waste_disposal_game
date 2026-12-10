// The words for Sortify points (SPEC.md 17.2). No DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pointsSentence, pointKindText, balanceText, serverResultText, REDEEM_TEXT } from '../js/text.js';

test('the points line on the summary: the total paid by the run, or nothing', () => {
  assert.equal(pointsSentence([{ kind: 'daily', amount: 10 }, { kind: 'dailyPerfect', amount: 5 }]), '+15 Sortify points.');
  assert.equal(pointsSentence([]), '');
  assert.equal(pointsSentence(undefined), '');
});

test('the server line adds the points paid to the saved message', () => {
  const res = { ok: true, data: { streak: { current: 2 }, best: null, rank: null, points: { awarded: [{ kind: 'daily', amount: 10 }] } } };
  assert.equal(serverResultText(res), 'Saved online. Daily streak: 2 days. +10 Sortify points.');
});

test('kinds and the balance read plainly; the redeem row says it is not possible yet', () => {
  assert.equal(pointKindText('dailyPerfect'), "Today's sort, all right");
  assert.equal(pointKindText('streak7'), '7-day streak');
  assert.equal(pointKindText('unknown-kind'), 'unknown-kind');
  assert.equal(balanceText(1), '1 Sortify point');
  assert.equal(balanceText(15), '15 Sortify points');
  assert.equal(REDEEM_TEXT.title, 'Redeem at mobility hubs: coming soon');
  assert.match(REDEEM_TEXT.note, /Nothing can be redeemed yet/);
});
