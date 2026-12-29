import { verifyFirebaseIdentity } from './firebase-identity.mjs';
import * as library from './routes/library.mjs';
import * as editors from './routes/editors.mjs';
import * as access from './routes/editor-access.mjs';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const routes = { '/api/library': library, '/api/editors': editors, '/api/editor-access': access };
    const route = routes[url.pathname];
    if (route) {
      const handler = route[request.method];
      if (!handler) return new Response('Method not allowed', { status: 405 });
      // Never trust identity headers supplied by the browser or a proxy.
      const headers = new Headers(request.headers);
      headers.delete('oai-authenticated-user-id');
      headers.delete('oai-authenticated-user-email');
      if (request.headers.has('authorization')) {
        const identity = await verifyFirebaseIdentity(request, env.FIREBASE_PROJECT_ID);
        if (identity) {
          headers.set('oai-authenticated-user-id', identity.id);
          headers.set('oai-authenticated-user-email', identity.email);
        }
      }
      return handler(new Request(request, { headers }));
    }
    if (url.pathname === '/') url.pathname = '/index.html';
    if (url.pathname === '/game') url.pathname = '/game.html';
    if (url.pathname === '/editor') url.pathname = '/editor.html';
    return env.ASSETS.fetch(new Request(url, request));
  },
};
