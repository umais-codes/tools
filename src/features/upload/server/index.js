import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { HttpError } from '../../../shared/server/http.js';
import { ROOT } from '../../../shared/server/paths.js';
import { removeStaleTempFiles, tempName } from '../../../shared/server/temp-files.js';

const UPLOAD_DIR = path.join(ROOT, 'uploads'); // temporary copies, deleted after each job

export const MAX_BYTES = (Number(process.env.MAX_UPLOAD_GB) || 4) * 1024 ** 3;

export function prepareUploads() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  removeStaleTempFiles(UPLOAD_DIR);
}

// Saves the request body as a temporary file. Whoever receives it deletes it when finished.
export async function receiveVideo(req, rawName) {
  const tooBig = `The video is larger than the ${MAX_BYTES / 1024 ** 3} GB limit.`;
  const declared = Number(req.headers['content-length']) || 0;
  if (declared > MAX_BYTES) throw new HttpError(413, tooBig);
  await fsp.mkdir(UPLOAD_DIR, { recursive: true }); // it may have been deleted in Explorer
  const disk = await fsp.statfs(UPLOAD_DIR);
  // Room for the temporary copy and for an output of up to the same size.
  if (declared * 2 > disk.bavail * disk.bsize) {
    throw new HttpError(507, 'There is not enough free disk space for this video.');
  }

  const file = path.join(UPLOAD_DIR, tempName('input'));
  let size = 0;
  const counter = new Transform({
    transform(chunk, _encoding, done) {
      size += chunk.length;
      done(size > MAX_BYTES ? new Error(tooBig) : null, chunk);
    },
  });
  try {
    await pipeline(req, counter, fs.createWriteStream(file));
    if (!size) throw new Error('The file is empty.');
  } catch (error) {
    await fsp.rm(file, { force: true }).catch(() => {});
    throw new HttpError(400, error.message);
  }
  return { file, size, name: safeName(rawName) };
}

// Never leaves half of an emoji at the end: such a name cannot be used in a web address.
const cut = (text, length) => text.slice(0, length).replace(/[\uD800-\uDBFF]$/, '');

function safeName(raw) {
  const name = path.basename(String(raw || '')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  const { name: base, ext } = path.parse(name);
  return `${cut(base, 120) || 'video'}${cut(ext, 10)}`;
}
