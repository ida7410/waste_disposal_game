// GET /api/leaderboard (SPEC.md 14.7). HTTP wiring only; logic in _lib/leaderboard.js.
import { nodeHandler } from './_lib/vercel.js';
import { leaderboardRoute } from './_lib/routes.js';

export default nodeHandler(leaderboardRoute, { methods: ['GET'] });
