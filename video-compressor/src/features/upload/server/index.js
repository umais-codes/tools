import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { HttpError } from '../../../shared/server/http.js';
import { ROOT } from '../../../shared/server/paths.js';
import { removeStaleTempFiles, tempName } from '../../../shared/server/temp-files.js';

const UPLOAD_DIR = path.join(ROOT, 'uploads'); // temporary copies, deleted after each job

export const MAX_VIDEO_BYTES = (Number(process.env.MAX_UPLOAD_GB) || 4) * 1024 ** 3;
export const MAX_IMAGE_BYTES = 200 * 1024 ** 2;

export function prepareUploads() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  removeStaleTempFiles(UPLOAD_DIR);
}

export const receiveVideo = (req, name) => receiveFile(req, name, 'video', MAX_VIDEO_BYTES);
export const receiveImage = (req, name) => receiveFile(req, name, 'picture', MAX_IMAGE_BYTES);

// Saves the request body as a temporary file. Whoever receives it deletes it when finished.
async function receiveFile(req, rawName, noun, maxBytes) {
  const limit = maxBytes >= 1024 ** 3 ? `${maxBytes / 1024 ** 3} GB` : `${maxBytes / 1024 ** 2} MB`;
  const tooBig = `The ${noun} is larger than the ${limit} limit.`;
  const declared = Number(req.headers['content-length']) || 0;
  if (declared > maxBytes) throw new HttpError(413, tooBig);
  await fsp.mkdir(UPLOAD_DIR, { recursive: true }); // it may have been deleted in Explorer
  const disk = await fsp.statfs(UPLOAD_DIR);
  // Room for the temporary copy and for an output of up to the same size.
  if (declared * 2 > disk.bavail * disk.bsize) {
    throw new HttpError(507, `There is not enough free disk space for this ${noun}.`);
  }

  const file = path.join(UPLOAD_DIR, tempName('input'));
  let size = 0;
  const counter = new Transform({
    transform(chunk, _encoding, done) {
      size += chunk.length;
      done(size > maxBytes ? new Error(tooBig) : null, chunk);
    },
  });
  try {
    await pipeline(req, counter, fs.createWriteStream(file));
    if (!size) throw new Error('The file is empty.');
  } catch (error) {
    await fsp.rm(file, { force: true }).catch(() => {});
    throw new HttpError(400, error.message);
  }
  return { file, size, name: safeName(rawName, noun) };
}

// Never leaves half of an emoji at the end: such a name cannot be used in a web address.
const cut = (text, length) => text.slice(0, length).replace(/[\uD800-\uDBFF]$/, '');

function safeName(raw, noun) {
  const name = path.basename(String(raw || '')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  const { name: base, ext } = path.parse(name);
  return `${cut(base, 120) || noun}${cut(ext, 10)}`;
}
