import fsp from 'node:fs/promises';
import path from 'node:path';
import { HttpError } from '../../shared/server/http.js';
import { SRC_DIR } from '../../shared/server/paths.js';

const TYPES = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml' };
// Only files directly inside a client folder. Server code and other paths never match.
const CLIENT_FILE = /^\/((?:app|shared|features\/[a-z-]+)\/client\/[a-z-]+\.(js|css|svg))$/;

async function sendFile(res, file, type) {
  const content = await fsp.readFile(path.join(SRC_DIR, file)).catch((error) => {
    throw error.code === 'ENOENT' ? new HttpError(404, 'Not found') : error;
  });
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
  res.end(content);
}

export const staticRoutes = [
  {
    method: 'GET',
    path: /^\/$/,
    handler: (req, res) => sendFile(res, 'app/client/index.html', 'text/html; charset=utf-8'),
  },
  {
    method: 'GET',
    path: CLIENT_FILE,
    handler: (req, res, { params: [file, extension] }) => sendFile(res, file, TYPES[extension]),
  },
];
