import { HttpError } from '../../../shared/server/http.js';

// Higher numbers mean better quality and bigger files. Each format has its own scale.
// For PNG a number limits the colours, and null keeps every pixel exactly as it was.
export const FORMATS = {
  jpeg: { extension: 'jpg', quality: { high: 85, medium: 75, small: 60 } },
  webp: { extension: 'webp', quality: { high: 86, medium: 78, small: 60 } },
  avif: { extension: 'avif', quality: { high: 71, medium: 60, small: 49 } },
  png: { extension: 'png', quality: { high: null, medium: 90, small: 60 } },
};
// What "same as the original" becomes. Formats that websites and apps often refuse become JPEG,
// and GIF becomes WebP because that keeps the animation.
const SAME = { jpeg: 'jpeg', webp: 'webp', avif: 'avif', png: 'png', gif: 'webp', tiff: 'jpeg', heic: 'jpeg', bmp: 'jpeg' };
const LARGEST_SIDES = [0, 3840, 2560, 1920, 1280, 800]; // 0 keeps the original size

// How much to compress. Each mode returns what the job needs to know.
const MODES = {
  quality(params) {
    const quality = params.get('quality') ?? 'medium';
    if (!Object.hasOwn(FORMATS.jpeg.quality, quality)) throw new HttpError(400, 'Unknown quality.');
    return { quality };
  },
  percent(params) {
    const percent = Number(params.get('percent'));
    if (!(percent >= 10 && percent <= 90)) throw new HttpError(400, 'The reduction must be between 10% and 90%.');
    return { percent };
  },
  size(params) {
    const maxKb = Number(params.get('maxKb'));
    if (!(maxKb >= 10 && maxKb < Infinity)) throw new HttpError(400, 'The maximum size must be at least 10 KB.');
    return { maxBytes: maxKb * 1024 };
  },
};

export function parseOptions(params) {
  const mode = params.get('mode') ?? 'quality';
  const format = params.get('format') ?? 'same';
  const maxSide = Number(params.get('maxSide') ?? 0);
  if (!Object.hasOwn(MODES, mode)) throw new HttpError(400, 'Unknown compression mode.');
  if (format !== 'same' && !Object.hasOwn(FORMATS, format)) throw new HttpError(400, 'Unknown format.');
  if (!LARGEST_SIDES.includes(maxSide)) throw new HttpError(400, 'Unknown picture size.');
  const details = params.get('details') ?? 'remove';
  if (!['remove', 'keep'].includes(details)) throw new HttpError(400, 'Unknown choice for photo details.');
  return { ...MODES[mode](params), format, maxSide, details };
}

// The fields of a job for this picture.
export function createJob(picture, { percent, maxBytes, ...options }) {
  const format = options.format === 'same' ? SAME[picture.type] : options.format;
  const limit = percent ? picture.size * (1 - percent / 100) : maxBytes;
  return {
    ...options,
    type: picture.type,
    format,
    extension: FORMATS[format].extension,
    suffix: 'compressed',
    // A picture that is already smaller than the limit must not grow to fill it.
    maxBytes: limit && Math.min(limit, picture.size),
  };
}
