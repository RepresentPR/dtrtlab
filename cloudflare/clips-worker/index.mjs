// Standalone Worker for the optional community-upload API. NOT deployed from here.
// It is routed ONLY at dtrtlab.com/api/clips/*, so the Pages site and its static pages never invoke it.
import { handleClipsApi } from '../clips-api.mjs';
export default {
  async fetch(request, env) {
    return (await handleClipsApi(request, env)) || new Response('Not found', { status: 404 });
  },
};
