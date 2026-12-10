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

test('Today\'s sort summary lines: score, points, streak, rank, and a nickname note only when there is none', async () => {
  const { dailyLines, rankLine } = await import('../js/text.js');
  const data = { score: 50, points: { awarded: [{ kind: 'daily', amount: 10 }, { kind: 'dailyPerfect', amount: 5 }] },
    streak: { current: 1 }, rank: { score: { week: { rank: 2 }, all: { rank: 4 } }, streak: null } };
  assert.deepEqual(dailyLines(data, 'Ann'), ['Score 50', '+15 Sortify points', 'Daily streak: 1 day', 'Rank: #2 this week, #4 all time']);
  assert.deepEqual(dailyLines(data, null).at(-1), 'Add a nickname to appear on the boards');
  assert.equal(dailyLines(data, undefined).includes('Add a nickname to appear on the boards'), false, 'unknown: no note');
  assert.equal(rankLine(null), '');
});

test('history dates read as Today, Yesterday, or a short date', async () => {
  const { dayLabel } = await import('../js/text.js');
  assert.equal(dayLabel('2026-12-09', '2026-12-09'), 'Today');
  assert.equal(dayLabel('2026-12-08', '2026-12-09'), 'Yesterday');
  assert.equal(dayLabel('2026-12-02', '2026-12-09'), 'Dec 2');
});

test('the done card gives the score in words, never as "pts"', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  assert.match(src, /right · score \$\{result\.score\}/);
  assert.doesNotMatch(src, /\bpts\b/);
});

test('"Sortify point" for 1, "Sortify points" for any other amount, everywhere points are written', async () => {
  const { pointsLabel, pointsSentence, levelLines } = await import('../js/text.js');
  assert.equal(pointsLabel(1), 'Sortify point');
  assert.equal(pointsLabel(5), 'Sortify points');
  assert.equal(pointsSentence([{ kind: 'replay', amount: 1 }]), '+1 Sortify point.');
  assert.equal(pointsSentence([{ kind: 'daily', amount: 10 }, { kind: 'dailyPerfect', amount: 5 }]), '+15 Sortify points.');
  assert.ok(levelLines({ score: 40, points: { awarded: [{ kind: 'replay', amount: 1 }] } }).includes('+1 Sortify point'));
  assert.ok(levelLines({ score: 40, points: { awarded: [{ kind: 'levelFirst', amount: 5 }] } }).includes('+5 Sortify points'));
});

test('the history label for a replay says what happened', async () => {
  const { pointKindText } = await import('../js/text.js');
  assert.equal(pointKindText('replay'), 'Replayed a level');
});

test('"New best score!" shows only for a run that beats an earlier best', async () => {
  const { levelLines } = await import('../js/text.js');
  assert.equal(levelLines({ score: 90, best: { isNew: true } })[0], 'Score 90 · New best score!');
  assert.equal(levelLines({ score: 90, best: { isNew: false } })[0], 'Score 90');
});
