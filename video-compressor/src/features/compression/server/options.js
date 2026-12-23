import { HttpError } from '../../../shared/server/http.js';

// Lower numbers mean better quality and bigger files. Each codec has its own scale.
// cpu: CRF for the processor encoders, gpu: QP for the graphics card encoders.
export const QUALITY = {
  high: { h264: { cpu: 22, gpu: 22 }, h265: { cpu: 25, gpu: 24 }, vp9: { cpu: 30 } },
  medium: { h264: { cpu: 26, gpu: 27 }, h265: { cpu: 29, gpu: 29 }, vp9: { cpu: 35 } },
  small: { h264: { cpu: 30, gpu: 32 }, h265: { cpu: 33, gpu: 34 }, vp9: { cpu: 41 } },
};
const RESOLUTIONS = [0, 1080, 720, 480]; // 0 keeps the original size

export const FORMATS = {
  mp4: { extension: 'mp4', codec: 'h264', audio: 'aac' },
  'mp4-h265': { extension: 'mp4', codec: 'h265', audio: 'aac' },
  mov: { extension: 'mov', codec: 'h264', audio: 'aac' },
  mkv: { extension: 'mkv', codec: 'h264', audio: 'aac' },
  webm: { extension: 'webm', codec: 'vp9', audio: 'libopus' },
};

// How much to compress. Each mode returns what the job needs to know.
const MODES = {
  quality(params) {
    const quality = params.get('quality') ?? 'medium';
    if (!Object.hasOwn(QUALITY, quality)) throw new HttpError(400, 'Unknown quality or resolution.');
    return { quality };
  },
  percent(params) {
    const percent = Number(params.get('percent'));
    if (!(percent >= 10 && percent <= 90)) throw new HttpError(400, 'The reduction must be between 10% and 90%.');
    return { percent };
  },
  size(params) {
    const maxMb = Number(params.get('maxMb'));
    if (!(maxMb >= 1 && maxMb < Infinity)) throw new HttpError(400, 'The maximum size must be at least 1 MB.');
    return { maxBytes: maxMb * 1024 ** 2 };
  },
};

export function parseOptions(params, gpuEncoders) {
  const mode = params.get('mode') ?? 'quality';
  const format = params.get('format') ?? 'mp4';
  const resolution = Number(params.get('resolution') ?? 0);
  if (!Object.hasOwn(MODES, mode)) throw new HttpError(400, 'Unknown compression mode.');
  if (!Object.hasOwn(FORMATS, format)) throw new HttpError(400, 'Unknown format.');
  const sound = params.get('sound') ?? 'keep';
  if (!['keep', 'remove'].includes(sound)) throw new HttpError(400, 'Unknown sound option.');
  const amount = MODES[mode](params);
  if (!RESOLUTIONS.includes(resolution)) throw new HttpError(400, 'Unknown quality or resolution.');
  const speed = params.get('speed') === 'fast' && gpuEncoders[FORMATS[format].codec] ? 'fast' : 'best';
  return { ...amount, format, resolution, speed, sound };
}
