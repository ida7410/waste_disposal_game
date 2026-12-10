// GET /api/players/me/book (SPEC.md 14.9, 17.7). HTTP wiring only; logic in _lib/routes.js.
import { nodeHandler } from '../../_lib/vercel.js';
import { bookRoute } from '../../_lib/routes.js';

export default nodeHandler(bookRoute, { methods: ['GET'] });
