import fsp from 'node:fs/promises';
import sharp from 'sharp';
import { ImageError } from '../../../shared/server/image-worker.js';
import { FORMATS } from './options.js';
import { searchPng, searchQuality } from './size-search.js';

sharp.cache(false); // otherwise Windows keeps some files locked after they were read

const MAX_AVIF_PIXELS = 50e6; // more would take minutes and over 1 GB of memory

// PNG without loss: which filter is smaller depends on the picture, so both are tried.
async function losslessPng(image) {
  const results = [];
  for (const adaptiveFiltering of [true, false]) {
    results.push(await image.clone().png({ compressionLevel: 9, adaptiveFiltering }).toBuffer({ resolveWithObject: true }));
  }
  return results.sort((a, b) => a.data.length - b.data.length)[0];
}

const ENCODERS = {
  jpeg: (image, quality) => image.jpeg({ quality, mozjpeg: true, chromaSubsampling: quality >= 85 ? '4:4:4' : '4:2:0' }),
  webp: (image, quality) => image.webp({ quality, effort: 4 }),
  avif: (image, quality) => image.avif({ quality, effort: 3, chromaSubsampling: '4:2:0' }),
  png: (image, quality) => image.png({ palette: true, quality, effort: 7 }),
};

// Runs in the worker process. task: { input, output, type, format, quality, maxBytes, maxSide, details }.
// The result is upright and in normal sRGB colours. Hidden details, such as the camera and the GPS location,
// are left out unless details is 'keep'.
export async function encodeImage({ input, output, type, format, quality, maxBytes, maxSide, details }) {
  const { autoOrient: full, pages = 1, pageHeight, hasAlpha } = await sharp(input).metadata();
  const animated = pages > 1 && ['gif', 'webp'].includes(type) && format === 'webp';
  const height = pageHeight ?? full.height;
  const fitted = maxSide ? Math.min(1, maxSide / Math.max(full.width, height)) : 1;

  async function encode(level, scale) {
    const width = Math.max(1, Math.round(full.width * fitted * scale));
    const pixels = width * height * fitted * scale;
    if (format === 'avif' && pixels > MAX_AVIF_PIXELS) {
      throw new ImageError('This picture is too large for AVIF. Choose JPEG or a smaller largest side.');
    }
    let image = sharp(input, { autoOrient: true, animated, failOn: 'error' });
    if (width < full.width) image = image.resize({ width });
    if (format === 'jpeg' && hasAlpha) image = image.flatten({ background: '#ffffff' }); // JPEG has no transparency
    if (details === 'keep') image = image.keepExif();
    const { data, info } = level === null
      ? await losslessPng(image)
      : await ENCODERS[format](image, level).toBuffer({ resolveWithObject: true });
    return { data, bytes: data.length, width: info.width, height: info.pageHeight ?? info.height, shrunk: scale < 1 };
  }

  let result;
  if (!maxBytes) result = await encode(FORMATS[format].quality[quality], 1);
  else if (format === 'png') result = await searchPng(maxBytes, encode, type === 'png' ? [null, 90, 60] : [90, 60]);
  else result = await searchQuality(format, maxBytes, encode);
  if (!result) throw new ImageError('This picture cannot be made that small. Choose a higher limit.');

  await fsp.writeFile(output, result.data);
  const notes = [
    result.shrunk && `The picture was also made smaller, to ${result.width} x ${result.height}, to reach this size.`,
    pages > 1 && !animated && 'Only the first picture of this file was kept.',
  ];
  return { width: result.width, height: result.height, note: notes.filter(Boolean).join(' ') };
}
