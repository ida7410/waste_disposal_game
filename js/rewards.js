// Sortify points rules (SPEC.md 17.2): data/rewards.json, checked here. No DOM.
// The server reads the values; the game shows the amounts it gets back.

export const REWARD_KEYS = [
  'daily', 'dailyPerfect', 'streak7', 'streak30', 'levelFirst', 'stepFirst', 'course', 'replay',
  'dailyCap', 'replayPerDay', 'streak7Step', 'streak30Step',
];
const STEP_KEYS = ['streak7Step', 'streak30Step'];

/** Returns a list of problems (empty when the rules are fine). */
export function validateRewards(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ['Rewards must be a JSON object.'];
  if (typeof data.version !== 'string') errors.push('Rewards need a "version" string.');
  for (const key of Object.keys(data)) {
    if (key !== 'version' && !REWARD_KEYS.includes(key)) errors.push(`Unknown rewards key "${key}".`);
  }
  for (const key of REWARD_KEYS) {
    const v = data[key];
    if (!Number.isInteger(v) || v < 0) {
      errors.push(`"${key}" must be a whole number, 0 or more.`);
    } else if (STEP_KEYS.includes(key) && v < 1) {
      errors.push(`"${key}" must be at least 1.`);
    }
  }
  if (Number.isInteger(data.dailyCap) && Number.isInteger(data.daily) && Number.isInteger(data.dailyPerfect)
    && data.dailyCap < data.daily + data.dailyPerfect) {
    errors.push('"dailyCap" must be at least "daily" + "dailyPerfect".');
  }
  return errors;
}
