// POST /api/results (SPEC.md 14.5). HTTP wiring only; logic in _lib/results.js.
import { nodeHandler } from './_lib/vercel.js';
import { resultsRoute } from './_lib/routes.js';

export default nodeHandler(resultsRoute, { methods: ['POST'] });
