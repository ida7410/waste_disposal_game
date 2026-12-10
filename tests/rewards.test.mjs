// data/rewards.json and its rules (SPEC.md 17.2). No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateRewards } from '../js/rewards.js';

const good = JSON.parse(readFileSync(new URL('../data/rewards.json', import.meta.url), 'utf8'));

test('the bundled rewards match the 17.2 table', () => {
  assert.deepEqual(
    { daily: good.daily, dailyPerfect: good.dailyPerfect, streak7: good.streak7, streak30: good.streak30,
      levelFirst: good.levelFirst, stepFirst: good.stepFirst, course: good.course, replay: good.replay,
      replayPerDay: good.replayPerDay, dailyCap: good.dailyCap, streak7Step: good.streak7Step, streak30Step: good.streak30Step },
    { daily: 10, dailyPerfect: 5, streak7: 20, streak30: 50, levelFirst: 5, stepFirst: 15, course: 50, replay: 1,
      replayPerDay: 3, dailyCap: 20, streak7Step: 7, streak30Step: 30 },
  );
  assert.deepEqual(validateRewards(good), []);
});

test('the rules reject unknown keys, negative or fractional values, and a cap below the daily amounts', () => {
  assert.match(validateRewards({ ...good, bonus: 5 }).join(), /Unknown rewards key "bonus"/);
  assert.match(validateRewards({ ...good, daily: -1 }).join(), /"daily" must be a whole number/);
  assert.match(validateRewards({ ...good, replay: 1.5 }).join(), /"replay" must be a whole number/);
  assert.match(validateRewards({ ...good, dailyCap: 14 }).join(), /"dailyCap" must be at least/);
  assert.match(validateRewards({ ...good, streak7Step: 0 }).join(), /"streak7Step" must be at least 1/);
  const missing = { ...good }; delete missing.course;
  assert.match(validateRewards(missing).join(), /"course" must be a whole number/);
  assert.match(validateRewards([]).join(), /must be a JSON object/);
});
