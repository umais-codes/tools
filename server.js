// Starts the app and connects the features to each other. The features do not import one another.
import { createHttpServer } from './src/app/server/http-server.js';
import { openWindow } from './src/app/server/open-window.js';
import { staticRoutes } from './src/app/server/static.js';
import { createCompression, findFfmpeg, findGpuEncoders } from './src/features/compression/server/index.js';
import {
  OUTPUT_DIR, createOutput, outputRoutes, prepareOutputs,
} from './src/features/output/server/index.js';
import { MAX_BYTES, prepareUploads, receiveVideo } from './src/features/upload/server/index.js';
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
  console.log(`Video Compressor is already running at ${address}`);
  if (openRequested) openWindow(address);
  process.exit(0);
}

// Checked before anything else, because finding the encoders takes a few seconds.
if (await isAlreadyRunning()) useRunningApp();

const ffmpeg = findFfmpeg();
if (!ffmpeg) {
  console.error('FFmpeg was not found. Set FFMPEG_PATH to the full path of ffmpeg.exe and try again.');
  process.exit(1);
}
const gpuEncoders = findGpuEncoders(ffmpeg);

prepareUploads();
prepareOutputs();

const compression = createCompression({ encoders: { ffmpeg, gpuEncoders }, receiveVideo, createOutput });
const infoRoute = {
  method: 'GET',
  path: /^\/api\/info$/,
  handler: (req, res) => sendJson(res, 200, {
    gpuEncoders,
    maxBytes: MAX_BYTES,
    outputDir: OUTPUT_DIR,
  }),
};

const server = createHttpServer({
  port: PORT,
  routes: [
    ...staticRoutes,
    infoRoute,
    ...compression.routes,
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
  console.log(`Video Compressor is running at ${address}`);
  console.log(`FFmpeg: ${ffmpeg}`);
  console.log(`Graphics card encoder: ${Object.values(gpuEncoders).join(', ') || 'not available'}`);
  console.log('Press Ctrl+C to stop.');
  if (openRequested) openWindow(address);
});

process.on('exit', () => compression.stopAll());
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit(0));
