import os from 'node:os';
import ort from 'onnxruntime-node';
import sharp from 'sharp';
import { ImageError } from '../../../shared/server/image-worker.js';
import { estimateEdgeColours } from './edge-colours.js';
import { readModel } from './model.js';

sharp.cache(false); // otherwise Windows keeps some files locked after they were read

const MAX_PIXELS = 50e6; // a larger picture would need more memory than most PCs have free
const THREADS = 4;
// Measured on this kind of PC: what the model needs while it works, and what the picture itself needs.
const MODEL_MEMORY = { 512: 1.5e9, 768: 1.9e9, 1024: 2.75e9 };
const BYTES_PER_PIXEL = 14;

let session = null;
let sessionSize = 0;

// Without this check a PC that is low on memory would become unusable for minutes.
function checkMemory(size, pixels) {
  const loaded = sessionSize ? 0.5e9 : 0; // already taken by the model of the previous picture
  const needed = MODEL_MEMORY[size] - loaded + pixels * BYTES_PER_PIXEL;
  if (os.freemem() >= needed) return;
  throw new ImageError(`This needs about ${(needed / 1e9).toFixed(1)} GB of free memory. Close some programs${size > 512 ? ' or choose less detail' : ''}, and try again.`);
}

// Loading takes a few seconds, so the model stays loaded for the next picture.
async function loadModel(size) {
  if (sessionSize === size) return;
  await session?.release();
  session = null;
  sessionSize = 0;
  session = await ort.InferenceSession.create(await readModel(size), {
    // On the processor: with DirectML the graphics driver of this kind of PC stops in the middle of the work.
    executionProviders: ['cpu'],
    intraOpNumThreads: THREADS,
    enableCpuMemArena: false, // needs less memory
    enableMemPattern: false,
    logSeverityLevel: 3,
  });
  sessionSize = size;
}

// Upright pixels in normal colours. rgb is for the model, and rgba also has the picture's own transparency.
async function readPicture(input, size) {
  const { width: w, height: h } = await sharp(input).metadata();
  if (w * h > MAX_PIXELS) {
    throw new ImageError('This picture has more than 50 megapixels. Make it smaller with Compress images first.');
  }
  checkMemory(size, w * h);
  const { data: rgba, info: { width, height } } = await sharp(input, { autoOrient: true, failOn: 'error' })
    .toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const rgb = await sharp(rgba, { raw: { width, height, channels: 4 } })
    .flatten({ background: '#ffffff' }).raw().toBuffer();
  return { rgba, rgb, width, height };
}

// The model wants red, green and blue after each other, as numbers from 0 to 1.
async function toTensor({ rgb, width, height }, size) {
  const pixels = await sharp(rgb, { raw: { width, height, channels: 3 } })
    .resize(size, size, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer();
  const count = size * size;
  const values = new Float32Array(3 * count);
  for (let i = 0; i < count; i++) {
    for (let c = 0; c < 3; c++) values[c * count + i] = pixels[i * 3 + c] / 255;
  }
  return new ort.Tensor('float32', values, [1, 3, size, size]);
}

// One byte per pixel: 0 is background and 255 is subject.
async function findSubject(picture, size) {
  const { masks, scores } = await session.run({ images: await toTensor(picture, size) });
  const [, , height, width] = masks.dims;
  // The model gives three answers and says how good it thinks each one is.
  const best = scores.data.indexOf(Math.max(...scores.data));
  const answer = masks.data.subarray(best * width * height, (best + 1) * width * height);
  const data = Buffer.from(Uint8Array.from(answer, (value) => Math.round(Math.min(1, Math.max(0, value)) * 255)));
  if (!data.some((value) => value > 127)) {
    throw new ImageError('No clear subject was found in this picture.');
  }
  return { data, width, height };
}

const maskImage = ({ data, width, height }) => sharp(data, { raw: { width, height, channels: 1 } });

// Makes everything around the subject transparent, in picture.rgba itself.
async function applyMask(picture, mask) {
  const { rgba, rgb, width, height } = picture;
  // The mask is usually smaller than the picture. Smoothing hides its pixels, which would show as steps.
  const enlarged = Math.max(width / mask.width, height / mask.height) > 1.2;
  const smooth = enlarged
    ? { ...mask, data: await maskImage(mask).blur(0.7).toColourspace('b-w').raw().toBuffer() }
    : mask;
  const alpha = await maskImage(smooth).resize(width, height, { fit: 'fill', kernel: 'cubic' })
    .toColourspace('b-w').raw().toBuffer();
  const colours = await estimateEdgeColours(picture, smooth);

  for (let i = 0; i < width * height; i++) {
    const a = Math.round((alpha[i] * rgba[i * 4 + 3]) / 255);
    rgba[i * 4 + 3] = a;
    if (a === 255) continue;
    for (let c = 0; c < 3; c++) {
      const subject = colours.subject[i * 3 + c];
      const mixed = (a / 255) * subject + (1 - a / 255) * colours.background[i * 3 + c];
      // Fully transparent pixels become black, so the old background cannot be brought back.
      rgba[i * 4 + c] = a && Math.min(255, Math.max(0, Math.round(subject + (a / 255) * (rgb[i * 3 + c] - mixed))));
    }
  }
}

// The smallest rectangle around everything that can be seen.
function subjectArea({ rgba, width, height }) {
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] < 10) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  return right < 0 ? { left: 0, top: 0, width, height }
    : { left, top, width: right - left + 1, height: bottom - top + 1 };
}

const ENCODERS = {
  png: (image) => image.png({ compressionLevel: 6 }),
  webp: (image) => image.webp({ quality: 90, alphaQuality: 100 }),
  jpeg: (image) => image.jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: '4:4:4' }),
};

// Runs in the worker process. task: { input, output, size, colour, crop, format }.
// Without a colour the background stays transparent. crop 'subject' cuts off the empty space around it.
export async function cutOut({ input, output, size, colour, crop, format }, onStage) {
  const picture = await readPicture(input, size);
  if (sessionSize !== size) onStage('loading');
  await loadModel(size);
  onStage('finding');
  const mask = await findSubject(picture, size);
  onStage('finishing');
  await applyMask(picture, mask);
  const { width, height } = picture;
  let image = sharp(picture.rgba, { raw: { width, height, channels: 4 } });
  if (crop === 'subject') image = image.extract(subjectArea(picture));
  if (colour) image = image.flatten({ background: colour });
  const saved = await ENCODERS[format](image).toFile(output);
  return { width: saved.width, height: saved.height, cropped: crop === 'subject' };
}
