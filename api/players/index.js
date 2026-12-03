// POST /api/players (SPEC.md 14.4, way 1). HTTP wiring only; logic in _lib/routes.js.
import { nodeHandler } from '../_lib/vercel.js';
import { createPlayerRoute } from '../_lib/routes.js';

export default nodeHandler(createPlayerRoute, { methods: ['POST'] });
