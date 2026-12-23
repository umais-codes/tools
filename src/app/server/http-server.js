import http from 'node:http';
import { HttpError, sendJson } from '../../shared/server/http.js';

// Only this page may use the server. Other websites open in the browser must not reach it.
function isLocalRequest(req, port) {
  // URL leaves out the port when it is 80, as browsers do.
  const hosts = ['localhost', '127.0.0.1'].map((name) => new URL(`http://${name}:${port}`).host);
  if (!hosts.includes(req.headers.host)) return false;
  const { origin } = req.headers;
  return !origin || hosts.some((host) => origin === `http://${host}`);
}

// A route is { method, path, handler(req, res, { query, params }) }, where path is a RegExp
// and params are its captured groups.
export function createHttpServer({ port, routes }) {
  async function handle(req, res) {
    if (!isLocalRequest(req, port)) throw new HttpError(403, 'Forbidden');
    const { pathname, searchParams: query } = new URL(req.url, `http://localhost:${port}`);
    for (const route of routes) {
      const match = req.method === route.method && pathname.match(route.path);
      if (match) return route.handler(req, res, { query, params: match.slice(1) });
    }
    throw new HttpError(404, 'Not found');
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((error) => {
      const expected = error instanceof HttpError;
      if (!expected) console.error(error);
      if (res.headersSent) res.destroy();
      else if (!res.destroyed) {
        sendJson(res, expected ? error.status : 500, {
          error: expected ? error.message : 'Something went wrong on the server.',
        });
      }
    });
  });
  server.requestTimeout = 0; // large files may take longer than the default 5 minutes
  return server;
}
