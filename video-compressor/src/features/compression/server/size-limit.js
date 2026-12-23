import fsp from 'node:fs/promises';
import { encode, probe } from './encode.js';

const MARGIN = 0.97; // aims a little under the limit, because encoders do not hit a size exactly
const MIN_VIDEO_KBPS = 100; // below this the picture is unusable
const MAX_ATTEMPTS = 3;

// Compresses to at most job.maxBytes by spreading the allowed size over the length of the video.
export async function encodeToSize(job, encoders) {
  const limit = `${(job.maxBytes / 1024 ** 2).toFixed(1)} MB`;
  const { duration, hasSound } = await probe(job, encoders);
  if (!duration) throw new Error('The length of this video is unknown, so its size cannot be planned. Compress by quality instead.');

  // A video that is already smaller than the limit must not grow to fill it.
  let total = (Math.min(job.maxBytes, job.inputSize) * 8 * MARGIN) / duration / 1000;
  let audio = total < 600 ? 64 : 128;
  if (job.sound === 'remove' || !hasSound) audio = 0;
  let lastSize = Infinity;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const video = Math.floor(total - audio);
    if (video < MIN_VIDEO_KBPS) {
      throw new Error(job.inputSize <= job.maxBytes
        ? `This video is already smaller than ${limit}. Keep the original, or compress it by quality.`
        : `At ${limit} this video would lose too much quality. Compress it less.`);
    }
    job.attempt = attempt;
    job.progress = 0;
    job.secondsLeft = undefined;
    await encode(job, encoders, { video, audio });
    const { size } = await fsp.stat(job.output);
    if (size <= job.maxBytes) return;
    if (size > lastSize * MARGIN) break; // the encoder cannot go lower, so another try is a waste of time
    lastSize = size;
    total *= (job.maxBytes / size) * MARGIN;
  }
  const advice = job.speed === 'fast' ? 'Use Best compression, or choose' : 'Compress it less, or choose';
  throw new Error(`This video could not be made as small as ${limit}. ${advice} a lower resolution.`);
}
