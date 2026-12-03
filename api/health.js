// GET /api/health (SPEC.md 14.9). HTTP wiring only; logic in _lib/routes.js.
import { nodeHandler } from './_lib/vercel.js';
import { healthRoute } from './_lib/routes.js';

export default nodeHandler(healthRoute, { methods: ['GET'] });
