import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from '../../../shared/server/paths.js';

// BEN3 by Prama LLC finds the subject of a picture. Licences: MIT, and the DINOv3 License of Meta for the
// part it is built on. Both allow commercial use. The address always gives this exact version.
export const MODEL = {
  file: path.join(ROOT, 'models/ben3.onnx'),
  url: 'https://huggingface.co/PramaLLC/BEN3/resolve/65375e59851e9ce58ca5033bfa44f4ff75aa00d5/ben3.onnx',
  bytes: 431727379,
  sha256: 'a8aee342cb7742e95cf1a3251201608e0978701c6ddc39598ca1b6fce7ccd4f3',
};

// The model looks at a square of 1024 x 1024 pixels. A smaller square is faster but misses thin parts.
// The size is written in the file at these two places, in steps of 128. They are only right for this exact file.
const SIZE_POSITIONS = [431727264, 431727269];
const ORIGINAL_SIZE = 1024;

export const isModelReady = () => fs.statSync(MODEL.file, { throwIfNoEntry: false })?.size === MODEL.bytes;

// The content of the model file, set to look at size x size pixels.
export async function readModel(size) {
  const content = await fsp.readFile(MODEL.file);
  for (const position of SIZE_POSITIONS) {
    if (content[position] !== ORIGINAL_SIZE / 128) throw new Error('This is not the expected model file');
    content[position] = size / 128;
  }
  return content;
}
