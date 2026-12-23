import { HttpError } from '../../../shared/server/http.js';

// How many pixels the model looks at, in each direction.
const DETAIL = { fast: 512, standard: 768, best: 1024 };
const EXTENSIONS = { png: 'png', webp: 'webp', jpeg: 'jpg' };
const COLOURS = { white: '#ffffff', black: '#000000' };

export function parseOptions(params) {
  const detail = params.get('detail') ?? 'standard';
  const background = params.get('background') ?? 'transparent';
  const format = params.get('format') ?? 'png';
  if (!Object.hasOwn(DETAIL, detail)) throw new HttpError(400, 'Unknown detail.');
  if (!Object.hasOwn(EXTENSIONS, format)) throw new HttpError(400, 'Unknown format.');
  const colour = background === 'colour' ? params.get('colour') : COLOURS[background];
  if (background !== 'transparent' && !/^#[0-9a-f]{6}$/i.test(colour)) throw new HttpError(400, 'Unknown background.');
  if (format === 'jpeg' && !colour) throw new HttpError(400, 'JPEG cannot be transparent. Choose PNG or WebP, or a background colour.');
  const crop = params.get('crop') ?? 'keep';
  if (!['keep', 'subject'].includes(crop)) throw new HttpError(400, 'Unknown choice for the size.');
  return { size: DETAIL[detail], format, colour, crop };
}

export const createJob = (picture, options) => ({
  ...options,
  type: picture.type,
  extension: EXTENSIONS[options.format],
  suffix: 'no-background',
});
