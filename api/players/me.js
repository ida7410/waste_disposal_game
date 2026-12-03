// GET /api/players/me (SPEC.md 14.9). PATCH and DELETE come in O4.
// HTTP wiring only; logic in _lib/routes.js.
import { nodeHandler } from '../_lib/vercel.js';
import { meRoute } from '../_lib/routes.js';

export default nodeHandler(meRoute, { methods: ['GET'] });
