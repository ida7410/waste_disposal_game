// GET, PATCH and DELETE /api/players/me (SPEC.md 14.9).
// HTTP wiring only; logic in _lib/routes.js.
import { nodeHandler } from '../_lib/vercel.js';
import { meRoute } from '../_lib/routes.js';

export default nodeHandler(meRoute, { methods: ['GET', 'PATCH', 'DELETE'] });
