// Downloads the model for the background remover, once. Run by setup.bat after the packages are installed.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { MODEL, isModelReady } from './src/features/background-removal/server/model.js';

const partial = `${MODEL.file}.part`;
const megabytes = (bytes) => Math.round(bytes / 1024 ** 2);

// Continues where an interrupted download stopped.
async function download() {
  const have = fs.statSync(partial, { throwIfNoEntry: false })?.size ?? 0;
  if (have >= MODEL.bytes) return;
  const response = await fetch(MODEL.url, { headers: have ? { Range: `bytes=${have}-` } : {} });
  if (!response.ok) throw new Error(`The download server answered with status ${response.status}.`);
  const continued = response.status === 206;
  let received = continued ? have : 0;
  async function* showProgress(chunks) {
    for await (const chunk of chunks) {
      received += chunk.length;
      process.stdout.write(`\r${megabytes(received)} of ${megabytes(MODEL.bytes)} MB `);
      yield chunk;
    }
  }
  await pipeline(Readable.fromWeb(response.body), showProgress, fs.createWriteStream(partial, { flags: continued ? 'a' : 'w' }));
  console.log();
}

async function verify() {
  const hash = createHash('sha256');
  await pipeline(fs.createReadStream(partial), hash);
  if (hash.digest('hex') === MODEL.sha256) return;
  fs.rmSync(partial);
  throw new Error('The downloaded file is damaged and was removed.');
}

if (isModelReady()) {
  console.log('The background removal model is already here.');
} else {
  try {
    console.log('Downloading the background removal model...');
    fs.mkdirSync(path.dirname(MODEL.file), { recursive: true });
    await download();
    await verify();
    fs.renameSync(partial, MODEL.file);
    console.log('The model is ready.');
  } catch (error) {
    console.error(`\nThe model could not be downloaded: ${error.message}\nCheck the internet connection and run setup.bat again. It continues where it stopped.`);
    process.exit(1);
  }
}
