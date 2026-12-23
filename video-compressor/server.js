// Starts the app and connects the features to each other. The features do not import one another.
import { createHttpServer } from './src/app/server/http-server.js';
import { openWindow } from './src/app/server/open-window.js';
import { staticRoutes } from './src/app/server/static.js';
import { createBackgroundRemoval } from './src/features/background-removal/server/index.js';
import { createCompression, findFfmpeg, findGpuEncoders } from './src/features/compression/server/index.js';
import { createImageCompression } from './src/features/image-compression/server/index.js';
import {
  OUTPUT_DIR, createOutput, outputRoutes, prepareOutputs,
} from './src/features/output/server/index.js';
import {
  MAX_IMAGE_BYTES, MAX_VIDEO_BYTES, prepareUploads, receiveImage, receiveVideo,
} from './src/features/upload/server/index.js';
import { sendJson } from './src/shared/server/http.js';

const PORT = Number(process.env.PORT) || 3000;

// Not localhost: that name can lead to another program that uses the same port over IPv6.
const address = `http://127.0.0.1:${PORT}`;
const openRequested = process.argv.includes('--open');

// True if the program on this port is this app and not something else.
async function isAlreadyRunning() {
  const info = await fetch(`${address}/api/info`, { signal: AbortSignal.timeout(5000) })
    .then((r) => r.json())
    .catch(() => null);
  return info?.outputDir?.toLowerCase() === OUTPUT_DIR.toLowerCase(); // d:\ and D:\ are the same
}

function useRunningApp() {
  console.log(`Media Tools is already running at ${address}`);
  if (openRequested) openWindow(address);
  process.exit(0);
}

// Checked before anything else, because finding the encoders takes a few seconds.
if (await isAlreadyRunning()) useRunningApp();

// Without FFmpeg only the image tools work.
const ffmpeg = findFfmpeg();
const gpuEncoders = ffmpeg ? findGpuEncoders(ffmpeg) : {};

prepareUploads();
prepareOutputs();

const compression = createCompression({ encoders: { ffmpeg, gpuEncoders }, receive: receiveVideo, createOutput });
const imageCompression = createImageCompression({ ffmpeg, receive: receiveImage, createOutput });
const backgroundRemoval = createBackgroundRemoval({ ffmpeg, receive: receiveImage, createOutput });
const tools = [compression, imageCompression, backgroundRemoval];

const infoRoute = {
  method: 'GET',
  path: /^\/api\/info$/,
  handler: (req, res) => sendJson(res, 200, {
    outputDir: OUTPUT_DIR,
    gpuEncoders,
    // Checked at every request, so the image tools appear as soon as setup.bat has finished.
    video: { ready: compression.isReady(), maxBytes: MAX_VIDEO_BYTES },
    images: { ready: imageCompression.isReady(), maxBytes: MAX_IMAGE_BYTES },
    background: { ready: backgroundRemoval.isReady(), maxBytes: MAX_IMAGE_BYTES },
  }),
};

const server = createHttpServer({
  port: PORT,
  routes: [
    ...staticRoutes,
    infoRoute,
    ...tools.flatMap((tool) => tool.routes),
    ...outputRoutes,
  ],
});

server.on('error', async (error) => {
  if (error.code !== 'EADDRINUSE') {
    console.error(error.message);
    process.exit(1);
  }
  if (await isAlreadyRunning()) useRunningApp(); // two starts at almost the same moment
  console.error(`Port ${PORT} is used by another program. Set PORT to a different number and try again.`);
  process.exit(1);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Media Tools is running at ${address}`);
  console.log(`FFmpeg: ${ffmpeg ?? 'not found. Set FFMPEG_PATH to the full path of ffmpeg.exe to compress videos'}`);
  console.log(`Graphics card encoder: ${Object.values(gpuEncoders).join(', ') || 'not available'}`);
  console.log('Press Ctrl+C to stop.');
  if (openRequested) openWindow(address);
});

process.on('exit', () => {
  for (const tool of tools) tool.stopAll();
});
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit(0));
