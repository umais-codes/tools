import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { HttpError } from './http.js';
import { tempName } from './temp-files.js';

const ascii = (bytes, from, to) => bytes.toString('latin1', from, to);

// Looks at the first bytes, because a file name can be wrong. SVG is refused on purpose: it is not made of pixels.
function detectType(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpeg';
  if (ascii(bytes, 1, 4) === 'PNG') return 'png';
  if (ascii(bytes, 0, 4) === 'GIF8') return 'gif';
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') return 'webp';
  if (['II*\0', 'MM\0*'].includes(ascii(bytes, 0, 4))) return 'tiff';
  if (ascii(bytes, 0, 2) === 'BM') return 'bmp';
  if (ascii(bytes, 4, 8) === 'ftyp') {
    // The brands say which codec is used. Some files name a general brand first, so all are checked.
    const brands = ascii(bytes, 8, Math.min(bytes.readUInt32BE(0), bytes.length));
    if (/avi[fs]/.test(brands)) return 'avif';
    if (/hei[cxms]|hev[cxms]|mif1|msf1/.test(brands)) return 'heic';
  }
  return null;
}

// Wraps the upload feature's receive, so only pictures get in. Adds the type to the upload.
export function onlyImages(receive) {
  return async (req, name) => {
    const upload = await receive(req, name);
    const handle = await fsp.open(upload.file);
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(64), 0, 64, 0).finally(() => handle.close());
    const type = bytesRead > 12 ? detectType(buffer.subarray(0, bytesRead)) : null;
    if (type) return { ...upload, type };
    await fsp.rm(upload.file, { force: true });
    throw new HttpError(415, 'This is not a picture that this app can open.');
  };
}

// The image library cannot read HEIC (iPhone photos) and BMP, so FFmpeg turns those into PNG first.
// PNG because FFmpeg then also copies the photo details, such as the camera and the date.
export async function makeReadable(job, ffmpeg) {
  if (!['heic', 'bmp'].includes(job.type)) return;
  if (!ffmpeg) throw new Error('HEIC and BMP pictures can only be opened when FFmpeg is installed.');
  const original = job.input;
  const converted = path.join(path.dirname(original), tempName('png'));
  try {
    await convert(job, ffmpeg, converted);
  } catch (error) {
    await fsp.rm(converted, { force: true }).catch(() => {});
    throw error;
  }
  job.input = converted; // the queue deletes it when the job ends
  await fsp.rm(original, { force: true }).catch(() => {});
}

function convert(job, ffmpeg, output) {
  return new Promise((resolve, reject) => {
    // No -map: FFmpeg then joins the tiles of an iPhone photo and turns it upright.
    const child = spawn(ffmpeg, ['-hide_banner', '-nostdin', '-y', '-loglevel', 'error', '-i', job.input,
      '-frames:v', '1', '-update', '1', '-pix_fmt', 'rgb24', '-c:v', 'png', '-compression_level', '1', output],
    { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    job.child = child;
    let log = '';
    child.stderr.on('data', (chunk) => { log = (log + chunk).slice(-4000); });
    child.on('error', reject);
    child.on('close', async (code) => {
      const made = await fsp.stat(output).catch(() => null);
      if (code === 0 && made?.size) resolve();
      else reject(new Error('This file is damaged or is not a picture that this app can open.', { cause: log }));
    });
  });
}
