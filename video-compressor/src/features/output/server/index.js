import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { HttpError, sendJson } from '../../../shared/server/http.js';
import { ROOT } from '../../../shared/server/paths.js';
import { isTempName, removeStaleTempFiles, tempName } from '../../../shared/server/temp-files.js';

export const OUTPUT_DIR = path.join(ROOT, 'outputs'); // finished files
const TYPES = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.webm': 'video/webm',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
};

// Also called later on, because the folder may have been deleted in Explorer.
const createOutputDir = () => fs.mkdirSync(OUTPUT_DIR, { recursive: true });

export function prepareOutputs() {
  createOutputDir();
  removeStaleTempFiles(OUTPUT_DIR);
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Windows does not move a file that another program, such as a player or virus scanner, has open.
// That usually passes within seconds. After that the file is copied, which is allowed more often.
async function moveFile(from, to) {
  for (let attempt = 1; attempt <= 10; attempt++) {
    try {
      return await fsp.rename(from, to);
    } catch (error) {
      if (!['EBUSY', 'EPERM', 'EACCES'].includes(error.code)) throw error;
      await wait(500);
    }
  }
  try {
    await fsp.copyFile(from, to, fs.constants.COPYFILE_EXCL);
  } catch (error) {
    if (error.code !== 'EEXIST') await fsp.rm(to, { force: true }).catch(() => {});
    throw error;
  }
  return fsp.rm(from, { force: true }).catch(() => {}); // still open: removed at a later start
}

// A file gets its real name only when it is complete, so every named file in the folder is usable.
// The suffix is added to the original name.
export function createOutput(extension, suffix) {
  createOutputDir();
  const file = path.join(OUTPUT_DIR, tempName(extension));
  return {
    file,
    async save(originalName) {
      const target = freePath(`${path.parse(originalName).name}-${suffix}`, extension);
      await moveFile(file, target).catch((error) => {
        throw new Error(`The file is finished, but another program has it open. Close that program, open the folder and rename ${path.basename(file)} before you start the app again.`, { cause: error.message });
      });
      return target;
    },
    discard: () => fsp.rm(file, { force: true }),
  };
}

function freePath(base, extension) {
  for (let n = 1; ; n++) {
    const file = path.join(OUTPUT_DIR, `${base}${n > 1 ? `-${n}` : ''}.${extension}`);
    if (!fs.existsSync(file)) return file;
  }
}

async function outputNames() {
  const names = await fsp.readdir(OUTPUT_DIR).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  return names.filter((name) => TYPES[path.extname(name)] && !isTempName(name));
}

async function listOutputs() {
  const files = await Promise.all((await outputNames()).map(async (name) => {
    const stat = await fsp.stat(path.join(OUTPUT_DIR, name)).catch(() => null); // deleted just now
    return stat && { name, size: stat.size, finishedAt: stat.mtimeMs };
  }));
  return files.filter(Boolean).sort((a, b) => b.finishedAt - a.finishedAt);
}

// Only names that are really in the folder are accepted, so no other file can be reached.
async function findOutput(encodedName) {
  let name;
  try {
    name = decodeURIComponent(encodedName);
  } catch { /* not a valid name */ }
  if (!(await outputNames()).includes(name)) throw new HttpError(404, 'Not found');
  return path.join(OUTPUT_DIR, name);
}

function openExplorer(args) {
  // Explorer has its own quoting rules, so the arguments are passed exactly as written.
  spawn('explorer.exe', args, { detached: true, stdio: 'ignore', windowsVerbatimArguments: true })
    .on('error', () => {})
    .unref();
}

export const outputRoutes = [
  {
    method: 'GET',
    path: /^\/api\/outputs$/,
    handler: async (req, res) => sendJson(res, 200, await listOutputs()),
  },
  {
    method: 'POST',
    path: /^\/api\/outputs\/open-folder$/,
    handler(req, res) {
      createOutputDir();
      openExplorer([`"${OUTPUT_DIR}"`]);
      sendJson(res, 200, { ok: true });
    },
  },
  {
    method: 'POST',
    path: /^\/api\/outputs\/([^/]+)\/show$/,
    async handler(req, res, { params: [name] }) {
      openExplorer([`/select,"${await findOutput(name)}"`]);
      sendJson(res, 200, { ok: true });
    },
  },
  {
    method: 'GET',
    path: /^\/api\/outputs\/([^/]+)$/,
    async handler(req, res, { params: [name] }) {
      const file = await findOutput(name);
      const { size } = await fsp.stat(file);
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(file)],
        'Content-Length': size,
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(file))}`,
      });
      await pipeline(fs.createReadStream(file), res).catch(() => {});
    },
  },
];
